import type { Request, Response, NextFunction } from 'express';
import * as usersService from './users.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await usersService.listUsers(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await usersService.createUser(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await usersService.updateUser(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
}

export async function listRoles(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await usersService.listRolesWithPermissions();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateRolePermissions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await usersService.updateRolePermissions(
      Number(req.params.id),
      req.body.permissionIds,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
