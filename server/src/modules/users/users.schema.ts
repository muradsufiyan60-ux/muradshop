import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination';

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(40).optional().nullable(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must include uppercase letter')
    .regex(/[a-z]/, 'Must include lowercase letter')
    .regex(/[0-9]/, 'Must include number'),
  roleId: z.coerce.number().int().positive(),
  isActive: z.boolean().default(true),
  canOverrideNegativeStock: z.boolean().default(false),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  roleId: z.coerce.number().int().positive().optional(),
  isActive: z.boolean().optional(),
  canOverrideNegativeStock: z.boolean().optional(),
  password: z
    .string()
    .min(8)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .optional(),
});

export const usersQuerySchema = paginationQuerySchema.extend({
  roleId: z.coerce.number().int().positive().optional(),
  isActive: z.enum(['all', 'true', 'false']).default('all'),
});

export const updateRolePermissionsSchema = z.object({
  permissionIds: z.array(z.coerce.number().int().positive()).min(1),
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
