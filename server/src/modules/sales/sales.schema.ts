import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const saleItemInputSchema = z.object({
  productId: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive().optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitPrice: z.coerce.number().min(0).optional(),
  discountAmount: z.coerce.number().min(0).default(0),
});

export const createSaleSchema = z.object({
  customerId: z.coerce.number().int().positive().optional().nullable(),
  discountAmount: z.coerce.number().min(0).default(0),
  paidAmount: z.coerce.number().min(0).optional(),
  paymentMethod: z.string().trim().min(1).max(48).default('Cash'),
  overrideNegativeStock: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(saleItemInputSchema).min(1, 'At least one item is required'),
});

export const salePaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.string().trim().min(1).max(48),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const returnSaleSchema = z.object({
  reason: z.string().trim().min(3, 'Return reason is required').max(500),
  items: z
    .array(
      z.object({
        saleItemId: z.coerce.number().int().positive(),
        quantityReturned: z.coerce.number().positive(),
      })
    )
    .min(1, 'Select at least one item to return'),
});

export const cancelSaleSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(500),
});

export const saleQuerySchema = paginationQuerySchema.extend({
  customerId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'completed', 'partially_paid', 'cancelled', 'refunded']).default('all'),
  paymentMethod: z.string().trim().optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export const saleIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
