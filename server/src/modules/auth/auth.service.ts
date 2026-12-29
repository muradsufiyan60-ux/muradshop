import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { users, roles, rolePermissions, permissions } from '../../db/schema/index';
import { hashPassword, verifyPassword } from '../../utils/password';
import { signAccessToken } from '../../utils/jwt';
import { BadRequestError, UnauthorizedError } from '../../utils/errors';
import { logActivity } from '../../utils/activityLogger';
import type { ChangePasswordInput, LoginInput, UpdateProfileInput } from './auth.schema';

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
