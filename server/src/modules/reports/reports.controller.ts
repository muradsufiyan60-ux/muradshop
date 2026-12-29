import type { Request, Response, NextFunction } from 'express';
import * as reportsService from './reports.service';

export async function salesReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportsService.getSalesReport(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function purchaseReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportsService.getPurchaseReport(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function inventoryReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportsService.getInventoryReport(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function financialReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportsService.getFinancialReport(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
