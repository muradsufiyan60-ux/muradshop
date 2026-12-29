import type { Request, Response, NextFunction } from 'express';
import * as expensesService from './expenses.service';

export async function listCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await expensesService.listExpenseCategories();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await expensesService.createExpenseCategory(req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await expensesService.listExpenses(req.query as never);
    res.json({
      success: true,
      data: { items: result.items, totalAmount: result.totalAmount },
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await expensesService.createExpense(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await expensesService.updateExpense(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await expensesService.deleteExpense(Number(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, message: 'Expense deleted' });
  } catch (error) {
    next(error);
  }
}
