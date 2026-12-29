import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const purchaseItemInputSchema = z.object({
  productId: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive().optional(),
  quantityOrdered: z.coerce.number().positive('Quantity must be greater than zero'),
  unitPurchasePrice: z.coerce.number().min(0, 'Unit cost must be >= 0'),
  batchNumber: z.string().trim().max(80).optional().nullable(),
  manufacturingDate: z.string().trim().optional().nullable(),
  expirationDate: z.string().trim().optional().nullable(),
});

export const createPurchaseSchema = z.object({
  supplierId: z.coerce.number().int().positive('Supplier is required'),
  status: z.enum(['draft', 'ordered']).default('ordered'),
  orderDate: z.string().trim().optional(),
  expectedDate: z.string().trim().optional().nullable(),
  discountAmount: z.coerce.number().min(0).default(0),
  additionalCosts: z.coerce.number().min(0).default(0),
  paidAmount: z.coerce.number().min(0).default(0),
  paymentMethod: z.string().trim().max(48).default('Cash'),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(purchaseItemInputSchema).min(1, 'At least one item is required'),
});

export const receivePurchaseSchema = z.object({
  receivedDate: z.string().trim().optional(),
  items: z
    .array(
      z.object({
        purchaseItemId: z.coerce.number().int().positive(),
        quantityReceived: z.coerce.number().positive(),
        batchNumber: z.string().trim().max(80).optional().nullable(),
        manufacturingDate: z.string().trim().optional().nullable(),
        expirationDate: z.string().trim().optional().nullable(),
      })
    )
    .min(1, 'Specify at least one item to receive'),
});

export const returnPurchaseSchema = z.object({
  reason: z.string().trim().min(3, 'Return reason is required').max(500),
  items: z
    .array(
      z.object({
        purchaseItemId: z.coerce.number().int().positive(),
        quantityReturned: z.coerce.number().positive(),
      })
    )
    .min(1, 'Specify at least one item to return'),
});

export const purchasePaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.string().trim().min(1).max(48),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updatePurchaseStatusSchema = z.object({
  status: z.enum(['ordered', 'cancelled']),
});

export const purchaseQuerySchema = paginationQuerySchema.extend({
  supplierId: z.coerce.number().int().positive().optional(),
  status: z
    .enum(['all', 'draft', 'ordered', 'partially_received', 'received', 'cancelled'])
    .default('all'),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export const purchaseIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
