import type { Request, Response, NextFunction } from 'express';
import * as batchesService from './batches.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await batchesService.listBatches(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function summary(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await batchesService.getExpirationSummary();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await batchesService.updateBatchStatus(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}
