import type { Request, Response, NextFunction } from 'express';
import * as inventoryService from './inventory.service';

export async function listInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await inventoryService.listInventory(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function createAdjustment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adjustment = await inventoryService.createStockAdjustment(
      req.body,
      req.user!,
      req.ip
    );
    res.status(201).json({ success: true, data: adjustment });
  } catch (error) {
    next(error);
  }
}

export async function listMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await inventoryService.listStockMovements(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}
