import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index';
import { users, roles, rolePermissions, permissions } from '../db/schema/index';
import { AUTH_COOKIE_NAME } from '../config/constants';
import { verifyAccessToken } from '../utils/jwt';
import { UnauthorizedError } from '../utils/errors';

export interface AuthenticatedUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  canOverrideNegativeStock: boolean;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

    const token = cookieToken || bearerToken;
    if (!token) {
      throw new UnauthorizedError('Authentication required');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired session token');
    }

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
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!userRow || !userRow.isActive) {
      throw new UnauthorizedError('Account is inactive or no longer exists');
    }

    if (userRow.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedError('Session has been invalidated. Please log in again.');
    }

    const permRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, userRow.roleId));

    req.user = {
      id: userRow.id,
      fullName: userRow.fullName,
      email: userRow.email,
      phone: userRow.phone,
      roleId: userRow.roleId,
      roleName: userRow.roleName,
      canOverrideNegativeStock: userRow.canOverrideNegativeStock,
      permissions: permRows.map((row) => row.code),
    };

    next();
  } catch (error) {
    next(error);
  }
}
