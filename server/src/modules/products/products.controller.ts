import type { Request, Response, NextFunction } from 'express';
import * as productsService from './products.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await productsService.listProducts(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const product = await productsService.getProductById(Number(req.params.id));
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const product = await productsService.createProduct(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const product = await productsService.updateProduct(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const hardDelete = req.query.hard === 'true';
    const result = await productsService.deleteOrArchiveProduct(
      Number(req.params.id),
      hardDelete,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function importBulk(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await productsService.importProducts(req.body.items, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function exportBulk(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await productsService.exportAllProducts();
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}
