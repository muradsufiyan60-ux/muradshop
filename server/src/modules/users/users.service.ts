import { and, asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { permissions, rolePermissions, roles, users } from '../../db/schema/index';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { hashPassword } from '../../utils/password';
import { logActivity } from '../../utils/activityLogger';
import { PERMISSIONS, SYSTEM_ROLES } from '../../config/constants';
import type { z } from 'zod';
import type { createUserSchema, updateUserSchema, usersQuerySchema } from './users.schema';

type CreateUserInput = z.infer<typeof createUserSchema>;
type UpdateUserInput = z.infer<typeof updateUserSchema>;
type UsersQuery = z.infer<typeof usersQuerySchema>;

export async function listUsers(query: UsersQuery) {
  const conditions = [];
  if (query.roleId) conditions.push(eq(users.roleId, query.roleId));
  if (query.isActive !== 'all') conditions.push(eq(users.isActive, query.isActive === 'true'));
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(users.fullName, pattern), ilike(users.email, pattern))!);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(users)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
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
      createdAt: users.createdAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.id))
    .where(whereClause)
    .orderBy(asc(users.fullName))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createUser(
  input: CreateUserInput,
  actorUserId: number,
  ipAddress?: string
) {
  const emailNormalized = input.email.toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, emailNormalized))
    .limit(1);
  if (existing) throw new ConflictError('A user with this email already exists');

  const [roleRow] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, input.roleId))
    .limit(1);
  if (!roleRow) throw new NotFoundError('Role not found');

  const passwordHash = await hashPassword(input.password);
  const [created] = await db
    .insert(users)
    .values({
      fullName: input.fullName,
      email: emailNormalized,
      phone: input.phone ?? null,
      passwordHash,
      roleId: input.roleId,
      isActive: input.isActive,
      canOverrideNegativeStock: input.canOverrideNegativeStock,
    })
    .returning({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      roleId: users.roleId,
      isActive: users.isActive,
      canOverrideNegativeStock: users.canOverrideNegativeStock,
      createdAt: users.createdAt,
    });

  await logActivity({
    userId: actorUserId,
    action: 'USER_CREATED',
    module: 'users',
    entityType: 'user',
    entityId: created.id,
    entityLabel: `${created.fullName} (${roleRow.name})`,
    ipAddress,
  });

  return { ...created, roleName: roleRow.name };
}

export async function updateUser(
  id: number,
  input: UpdateUserInput,
  actorUserId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!existing) throw new NotFoundError('User not found');

  if (id === actorUserId && input.isActive === false) {
    throw new BadRequestError('You cannot deactivate your own account');
  }

  let emailNormalized: string | undefined;
  if (input.email !== undefined) {
    emailNormalized = input.email.trim().toLowerCase();
    if (emailNormalized !== existing.email) {
      const [conflict] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, emailNormalized))
        .limit(1);
      if (conflict) {
        throw new ConflictError('A user with this email already exists');
      }
    }
  }

  const targetRoleId = input.roleId ?? existing.roleId;
  const [roleRow] = await db.select().from(roles).where(eq(roles.id, targetRoleId)).limit(1);
  if (!roleRow) throw new NotFoundError('Role not found');

  const shouldBumpTokenVersion =
    input.isActive === false ||
    (input.roleId !== undefined && input.roleId !== existing.roleId) ||
    (emailNormalized !== undefined && emailNormalized !== existing.email) ||
    Boolean(input.password);

  const passwordHash = input.password ? await hashPassword(input.password) : undefined;

  const [updated] = await db
    .update(users)
    .set({
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(emailNormalized !== undefined ? { email: emailNormalized } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.roleId !== undefined ? { roleId: input.roleId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.canOverrideNegativeStock !== undefined
        ? { canOverrideNegativeStock: input.canOverrideNegativeStock }
        : {}),
      ...(passwordHash ? { passwordHash } : {}),
      ...(shouldBumpTokenVersion ? { tokenVersion: sql`${users.tokenVersion} + 1` } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      roleId: users.roleId,
      isActive: users.isActive,
      canOverrideNegativeStock: users.canOverrideNegativeStock,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    });

  await logActivity({
    userId: actorUserId,
    action: 'USER_UPDATED',
    module: 'users',
    entityType: 'user',
    entityId: updated.id,
    entityLabel: updated.email,
    details: {
      roleId: updated.roleId,
      isActive: updated.isActive,
      passwordReset: Boolean(passwordHash),
    },
    ipAddress,
  });

  return { ...updated, roleName: roleRow.name };
}

export async function listRolesWithPermissions() {
  const allRoles = await db.select().from(roles).orderBy(asc(roles.id));
  const allPerms = await db.select().from(permissions).orderBy(asc(permissions.module), asc(permissions.id));
  const mappings = await db.select().from(rolePermissions);

  const permsByRole = new Map<number, number[]>();
  for (const m of mappings) {
    const list = permsByRole.get(m.roleId) ?? [];
    list.push(m.permissionId);
    permsByRole.set(m.roleId, list);
  }

  return {
    roles: allRoles.map((r) => ({
      ...r,
      permissionIds: permsByRole.get(r.id) ?? [],
    })),
    permissions: allPerms,
  };
}

export async function updateRolePermissions(
  roleId: number,
  permissionIds: number[],
  actorUserId: number,
  ipAddress?: string
) {
  const [roleRow] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  if (!roleRow) throw new NotFoundError('Role not found');

  const validPerms = await db
    .select()
    .from(permissions)
    .where(inArray(permissions.id, permissionIds));
  if (validPerms.length !== permissionIds.length) {
    throw new BadRequestError('One or more selected permissions do not exist');
  }

  if (roleRow.name === SYSTEM_ROLES.ADMINISTRATOR) {
    const codes = new Set(validPerms.map((p) => p.code));
    if (!codes.has(PERMISSIONS.ROLES_MANAGE) || !codes.has(PERMISSIONS.USERS_MANAGE)) {
      throw new BadRequestError(
        'Administrator role must retain users:manage and roles:manage permissions'
      );
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    await tx
      .insert(rolePermissions)
      .values(permissionIds.map((permissionId) => ({ roleId, permissionId })));

    // Invalidate tokens for users holding this role so updated permissions take immediate effect
    await tx
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.roleId, roleId));

    await logActivity(
      {
        userId: actorUserId,
        action: 'ROLE_PERMISSIONS_UPDATED',
        module: 'users',
        entityType: 'role',
        entityId: roleId,
        entityLabel: roleRow.name,
        details: { permissionCount: permissionIds.length },
        ipAddress,
      },
      tx
    );
  });

  return listRolesWithPermissions();
}
