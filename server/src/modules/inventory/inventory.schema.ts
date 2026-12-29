import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const createStockAdjustmentSchema = z.object({
  productId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  adjustmentType: z.enum(['addition', 'deduction', 'damaged', 'expired', 'correction', 'transfer']),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitId: z.coerce.number().int().positive().optional(),
  locationFrom: z.string().trim().max(80).optional().nullable(),
  locationTo: z.string().trim().max(80).optional().nullable(),
  batchNumber: z.string().trim().max(80).optional().nullable(),
  expirationDate: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(3, 'Please provide a reason for this adjustment').max(500),
});

export const movementsQuerySchema = paginationQuerySchema.extend({
  productId: z.coerce.number().int().positive().optional(),
  movementType: z.string().trim().optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export const inventoryListQuerySchema = paginationQuerySchema.extend({
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).default('all'),
  categoryId: z.coerce.number().int().positive().optional(),
});
