import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z
    .string()
    .trim()
    .email('Invalid email')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v)),
  address: z.string().trim().max(500).optional().nullable(),
  customerType: z.enum(['regular', 'walk_in']).default('regular'),
  isActive: z.boolean().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const customerQuerySchema = paginationQuerySchema.extend({
  customerType: z.enum(['all', 'regular', 'walk_in']).default('all'),
  hasBalance: z.enum(['all', 'true']).default('all'),
});

export const customerPaymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.string().trim().min(1).max(48),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const customerIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
