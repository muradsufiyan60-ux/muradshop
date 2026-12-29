import { z } from 'zod';

export const reportsQuerySchema = z.object({
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  productId: z.coerce.number().int().positive().optional(),
  granularity: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('daily'),
});
