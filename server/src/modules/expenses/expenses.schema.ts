import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const createExpenseSchema = z.object({
  expenseCategoryId: z.coerce.number().int().positive('Expense category is required'),
  description: z.string().trim().min(2, 'Description is required').max(255),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  paymentMethod: z.string().trim().min(1).max(48).default('Cash'),
  expenseDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  notes: z.string().trim().max(1000).optional().nullable(),
  attachmentUrl: z.string().trim().max(2000).optional().nullable(),
  attachmentName: z.string().trim().max(255).optional().nullable(),
});

export const updateExpenseSchema = createExpenseSchema.partial();

export const createExpenseCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
});

export const expenseQuerySchema = paginationQuerySchema.extend({
  expenseCategoryId: z.coerce.number().int().positive().optional(),
  paymentMethod: z.string().trim().optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export const expenseIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
