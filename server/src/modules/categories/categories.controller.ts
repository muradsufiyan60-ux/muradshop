import type { Request, Response, NextFunction } from 'express';
import * as categoriesService from './categories.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await categoriesService.listCategories(req.query as { status: 'active' | 'archived' | 'all'; search?: string });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const category = await categoriesService.createCategory(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const category = await categoriesService.updateCategory(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const reassignId = req.query.reassignToCategoryId
      ? Number(req.query.reassignToCategoryId)
      : undefined;
    await categoriesService.deleteCategory(Number(req.params.id), reassignId, req.user!.id, req.ip);
    res.json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    next(error);
  }
}
