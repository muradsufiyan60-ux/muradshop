import type { Request, Response, NextFunction } from 'express';
import * as purchasesService from './purchases.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await purchasesService.listPurchases(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.getPurchaseById(Number(req.params.id));
    res.json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.createPurchase(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.updatePurchaseStatus(
      Number(req.params.id),
      req.body.status,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}

export async function receive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.receivePurchaseItems(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}

export async function recordPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.recordPurchasePayment(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.status(201).json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}

export async function processReturn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const po = await purchasesService.returnPurchaseItems(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: po });
  } catch (error) {
    next(error);
  }
}
