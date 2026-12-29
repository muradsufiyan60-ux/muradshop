import type { Request, Response, NextFunction } from 'express';
import * as unitsService from './units.service';

export async function listUnits(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await unitsService.listUnits();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createUnit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await unitsService.createUnit(req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function listConversions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const productId = req.query.productId ? Number(req.query.productId) : undefined;
    const data = await unitsService.listConversions(productId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createConversion(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await unitsService.createConversion(req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function deleteConversion(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await unitsService.deleteConversion(Number(req.params.id));
    res.json({ success: true, message: 'Unit conversion deleted' });
  } catch (error) {
    next(error);
  }
}
