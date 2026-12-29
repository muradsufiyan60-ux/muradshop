import { z } from 'zod';

export const dashboardQuerySchema = z.object({
  period: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('daily'),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});
