import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(160),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().min(5, 'Phone number is required').max(40),
  email: z
    .string()
    .trim()
    .email('Invalid email')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === '' ? null : v)),
  address: z.string().trim().max(500).optional().nullable(),
  businessDescription: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export const supplierQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['all', 'active', 'inactive']).default('all'),
});

export const supplierIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
