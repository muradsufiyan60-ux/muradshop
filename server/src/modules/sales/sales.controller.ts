import type { Request, Response, NextFunction } from 'express';
import * as salesService from './sales.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await salesService.listSales(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sale = await salesService.getSaleById(Number(req.params.id));
    res.json({ success: true, data: sale });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sale = await salesService.createSale(req.body, req.user!, req.ip);
    res.status(201).json({ success: true, data: sale });
  } catch (error) {
    next(error);
  }
}

export async function recordPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sale = await salesService.recordSalePayment(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.status(201).json({ success: true, data: sale });
  } catch (error) {
    next(error);
  }
}

export async function processReturn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sale = await salesService.processSaleReturn(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: sale });
  } catch (error) {
    next(error);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sale = await salesService.cancelSale(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: sale });
  } catch (error) {
    next(error);
  }
}
