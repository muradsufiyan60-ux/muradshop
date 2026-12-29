import type { Request, Response, NextFunction } from 'express';
import * as dashboardService from './dashboard.service';

export async function overview(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await dashboardService.getDashboardOverview(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
