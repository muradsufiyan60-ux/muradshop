import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { users, roles, rolePermissions, permissions } from '../../db/schema/index';
import { hashPassword, verifyPassword } from '../../utils/password';
import { signAccessToken } from '../../utils/jwt';
import { AppError, BadRequestError, ForbiddenError, UnauthorizedError } from '../../utils/errors';
import { logActivity } from '../../utils/activityLogger';
import { SYSTEM_ROLES } from '../../config/constants';
import { seedReferenceData } from '../../db/seed/index';
import type {
  ChangePasswordInput,
  LoginInput,
  SetupAdminInput,
  UpdateProfileInput,
} from './auth.schema';

export interface AuthUserDTO {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  canOverrideNegativeStock: boolean;
  permissions: string[];
  lastLoginAt: Date | null;
}

async function getUserProfileWithPermissions(userId: number): Promise<AuthUserDTO> {
  const [userRow] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      roleId: users.roleId,
      roleName: roles.name,
      isActive: users.isActive,
      canOverrideNegativeStock: users.canOverrideNegativeStock,
      lastLoginAt: users.lastLoginAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow || !userRow.isActive) {
    throw new UnauthorizedError('User account not found or inactive');
  }

  const permRows = await db
    .select({ code: permissions.code })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, userRow.roleId));

  return {
    id: userRow.id,
    fullName: userRow.fullName,
    email: userRow.email,
    phone: userRow.phone,
    roleId: userRow.roleId,
    roleName: userRow.roleName,
    canOverrideNegativeStock: userRow.canOverrideNegativeStock,
    permissions: permRows.map((p) => p.code),
    lastLoginAt: userRow.lastLoginAt,
  };
}

export async function loginUser(
  input: LoginInput,
  ipAddress?: string
): Promise<{ token: string; user: AuthUserDTO }> {
  const emailNormalized = input.email.toLowerCase();

  const [userRow] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      passwordHash: users.passwordHash,
      roleId: users.roleId,
      isActive: users.isActive,
      tokenVersion: users.tokenVersion,
    })
    .from(users)
    .where(eq(users.email, emailNormalized))
    .limit(1);

  if (!userRow) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);
    if (count === 0) {
      throw new AppError(
        'No administrator account has been created yet on this database. Complete initial Administrator setup below.',
        409,
        'SETUP_REQUIRED'
      );
    }
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!userRow.isActive) {
    throw new UnauthorizedError('Your account has been deactivated. Contact an administrator.');
  }

  const valid = await verifyPassword(input.password, userRow.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const now = new Date();
  await db.update(users).set({ lastLoginAt: now, updatedAt: now }).where(eq(users.id, userRow.id));

  await logActivity({
    userId: userRow.id,
    action: 'USER_LOGIN',
    module: 'auth',
    entityType: 'user',
    entityId: userRow.id,
    entityLabel: userRow.email,
    ipAddress,
  });

  const token = signAccessToken({
    sub: userRow.id,
    roleId: userRow.roleId,
    tokenVersion: userRow.tokenVersion,
  });

  const user = await getUserProfileWithPermissions(userRow.id);
  return { token, user };
}

export async function setupInitialAdmin(
  input: SetupAdminInput,
  ipAddress?: string
): Promise<{ token: string; user: AuthUserDTO }> {
  const emailNormalized = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim() || 'Store Administrator';
  const passwordHash = await hashPassword(input.password);

  const created = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(88421002)`);

    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    if (count > 0) {
      throw new ForbiddenError(
        'An administrator account already exists. Please sign in with your staff credentials.'
      );
    }

    let [adminRole] = await tx
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR))
      .limit(1);

    if (!adminRole) {
      await seedReferenceData(tx);
      [adminRole] = await tx
        .select()
        .from(roles)
        .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR))
        .limit(1);
    }

    if (!adminRole) {
      throw new AppError('Administrator role could not be initialized', 500, 'INTERNAL_ERROR');
    }

    const now = new Date();
    const [insertedUser] = await tx
      .insert(users)
      .values({
        fullName,
        email: emailNormalized,
        passwordHash,
        roleId: adminRole.id,
        isActive: true,
        canOverrideNegativeStock: true,
        lastLoginAt: now,
        updatedAt: now,
      })
      .returning({
        id: users.id,
        email: users.email,
        roleId: users.roleId,
        tokenVersion: users.tokenVersion,
      });

    return insertedUser;
  });

  await logActivity({
    userId: created.id,
    action: 'ADMIN_INITIALIZED',
    module: 'auth',
    entityType: 'user',
    entityId: created.id,
    entityLabel: created.email,
    ipAddress,
  });

  const token = signAccessToken({
    sub: created.id,
    roleId: created.roleId,
    tokenVersion: created.tokenVersion,
  });

  const user = await getUserProfileWithPermissions(created.id);
  return { token, user };
}

export async function getCurrentUser(userId: number): Promise<AuthUserDTO> {
  return getUserProfileWithPermissions(userId);
}

export async function updateUserProfile(
  userId: number,
  input: UpdateProfileInput,
  ipAddress?: string
): Promise<AuthUserDTO> {
  await db
    .update(users)
    .set({
      fullName: input.fullName,
      phone: input.phone ?? null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  await logActivity({
    userId,
    action: 'PROFILE_UPDATED',
    module: 'auth',
    entityType: 'user',
    entityId: userId,
    entityLabel: input.fullName,
    ipAddress,
  });

  return getUserProfileWithPermissions(userId);
}

export async function changeUserPassword(
  userId: number,
  input: ChangePasswordInput,
  ipAddress?: string
): Promise<{ token: string }> {
  const [userRow] = await db
    .select({
      id: users.id,
      email: users.email,
      roleId: users.roleId,
      passwordHash: users.passwordHash,
      tokenVersion: users.tokenVersion,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow) {
    throw new UnauthorizedError('User not found');
  }

  const valid = await verifyPassword(input.currentPassword, userRow.passwordHash);
  if (!valid) {
    throw new BadRequestError('Current password is incorrect');
  }

  if (input.currentPassword === input.newPassword) {
    throw new BadRequestError('New password must be different from your current password');
  }

  const newHash = await hashPassword(input.newPassword);

  const [updated] = await db
    .update(users)
    .set({
      passwordHash: newHash,
      tokenVersion: sql`${users.tokenVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning({ tokenVersion: users.tokenVersion });

  await logActivity({
    userId,
    action: 'PASSWORD_CHANGED',
    module: 'auth',
    entityType: 'user',
    entityId: userId,
    entityLabel: userRow.email,
    ipAddress,
  });

  const token = signAccessToken({
    sub: userRow.id,
    roleId: userRow.roleId,
    tokenVersion: updated.tokenVersion,
  });

  return { token };
}
