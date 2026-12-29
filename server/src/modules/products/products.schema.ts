import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const productStatusEnum = z.enum(['active', 'inactive', 'archived']);

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(180),
  sku: z.string().trim().min(2, 'SKU is required').max(80),
  barcode: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  description: z.string().trim().max(1500).optional().nullable(),
  categoryId: z.coerce.number().int().positive('Category is required'),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  baseUnitId: z.coerce.number().int().positive('Base unit is required'),
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  initialStock: z.coerce.number().min(0, 'Initial stock cannot be negative').default(0),
  minStockLevel: z.coerce.number().min(0, 'Minimum stock level cannot be negative').default(10),
  trackExpiration: z.boolean().default(true),
  status: productStatusEnum.default('active'),
  initialBatchNumber: z.string().trim().max(80).optional().nullable(),
  initialExpirationDate: z.string().trim().optional().nullable(),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(180).optional(),
  sku: z.string().trim().min(2).max(80).optional(),
  barcode: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v)),
  description: z.string().trim().max(1500).optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  baseUnitId: z.coerce.number().int().positive().optional(),
  purchasePrice: z.coerce.number().min(0).optional(),
  sellingPrice: z.coerce.number().min(0).optional(),
  minStockLevel: z.coerce.number().min(0).optional(),
  trackExpiration: z.boolean().optional(),
  status: productStatusEnum.optional(),
});

export const productQuerySchema = paginationQuerySchema.extend({
  categoryId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).default('all'),
  status: z.enum(['all', 'active', 'inactive', 'archived']).default('active'),
  sortBy: z.enum(['name', 'sellingPrice', 'purchasePrice', 'currentStock', 'createdAt']).default('createdAt'),
});

export const importProductsSchema = z.object({
  items: z.array(createProductSchema).min(1, 'At least one product row is required').max(500),
});

export const productIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
