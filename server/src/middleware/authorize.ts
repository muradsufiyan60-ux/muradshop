import type { Request, Response, NextFunction } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import type { PermissionCode } from '../config/constants';

export function requirePermission(...required: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    const hasAll = required.every((perm) => req.user!.permissions.includes(perm));
    if (!hasAll) {
      next(new ForbiddenError('Insufficient permissions for this action'));
      return;
    }

    next();
  };
}

export function requireAnyPermission(...allowed: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    const hasAny = allowed.some((perm) => req.user!.permissions.includes(perm));
    if (!hasAny) {
      next(new ForbiddenError('Insufficient permissions for this action'));
      return;
    }

    next();
  };
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    if (!roles.includes(req.user.roleName)) {
      next(new ForbiddenError('Your role does not permit access to this resource'));
      return;
    }

    next();
  };
}
