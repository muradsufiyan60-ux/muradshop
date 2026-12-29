import { z } from 'zod';

export const createUnitSchema = z.object({
  name: z.string().trim().min(1).max(64),
  abbreviation: z.string().trim().min(1).max(24),
  unitType: z.enum(['weight', 'volume', 'count', 'packaging']),
  isBaseUnit: z.boolean().default(false),
});

export const createConversionSchema = z
  .object({
    productId: z.coerce.number().int().positive().optional().nullable(),
    fromUnitId: z.coerce.number().int().positive(),
    toUnitId: z.coerce.number().int().positive(),
    conversionFactor: z.coerce.number().positive('Conversion factor must be positive'),
  })
  .refine((d) => d.fromUnitId !== d.toUnitId, {
    message: 'Source and target units must be different',
  });

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
