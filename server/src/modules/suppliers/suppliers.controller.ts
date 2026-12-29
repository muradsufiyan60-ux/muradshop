import type { Request, Response, NextFunction } from 'express';
import * as suppliersService from './suppliers.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await suppliersService.listSuppliers(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const supplier = await suppliersService.getSupplierProfile(Number(req.params.id));
    res.json({ success: true, data: supplier });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const supplier = await suppliersService.createSupplier(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: supplier });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const supplier = await suppliersService.updateSupplier(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: supplier });
  } catch (error) {
    next(error);
  }
}
