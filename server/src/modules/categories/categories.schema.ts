import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  icon: z.string().trim().max(64).optional().nullable(),
  imageUrl: z.string().trim().max(1000).optional().nullable(),
  parentId: z.coerce.number().int().positive().optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  status: z.enum(['active', 'archived']).optional(),
});

export const categoryIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const deleteCategoryQuerySchema = z.object({
  reassignToCategoryId: z.coerce.number().int().positive().optional(),
});

export const categoryQuerySchema = z.object({
  status: z.enum(['active', 'archived', 'all']).default('active'),
  search: z.string().trim().optional(),
});
