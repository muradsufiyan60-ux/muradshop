import type { Request, Response, NextFunction } from 'express';
import * as customersService from './customers.service';

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await customersService.listCustomers(req.query as never);
    res.json({ success: true, data: result.items, meta: result.meta });
  } catch (error) {
    next(error);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await customersService.getCustomerProfile(Number(req.params.id));
    res.json({ success: true, data: customer });
  } catch (error) {
    next(error);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await customersService.createCustomer(req.body, req.user!.id, req.ip);
    res.status(201).json({ success: true, data: customer });
  } catch (error) {
    next(error);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const customer = await customersService.updateCustomer(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.json({ success: true, data: customer });
  } catch (error) {
    next(error);
  }
}

export async function recordPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await customersService.recordCustomerPayment(
      Number(req.params.id),
      req.body,
      req.user!.id,
      req.ip
    );
    res.status(201).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}
