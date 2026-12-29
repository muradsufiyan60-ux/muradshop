import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const batchesQuerySchema = paginationQuerySchema.extend({
  productId: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'active', 'depleted', 'expired', 'quarantined']).default('all'),
  expiryWindow: z
    .enum(['all', 'expired', 'expiring_7', 'expiring_30', 'expiring_60', 'no_expiry'])
    .default('all'),
});

export const updateBatchStatusSchema = z.object({
  status: z.enum(['active', 'expired', 'quarantined']),
  reason: z.string().trim().min(3, 'Please provide a reason').max(500),
});

export const batchIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
