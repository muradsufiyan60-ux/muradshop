import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

if (!process.env.DATABASE_URL?.trim()) {
  const fallbackDbUrl =
    process.env.DATABASE_URL_POOLED?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim();
  if (fallbackDbUrl) {
    process.env.DATABASE_URL = fallbackDbUrl;
  }
}

const isVercelRuntime = Boolean(process.env.VERCEL);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (val) => val.startsWith('postgres://') || val.startsWith('postgresql://'),
      'DATABASE_URL must be a valid PostgreSQL connection string'
    ),
  JWT_SECRET: isVercelRuntime
    ? z.string().default('')
    : z.string().min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

export interface EnvConfigStatus {
  isReady: boolean;
  code: 'OK' | 'DATABASE_NOT_CONFIGURED';
  reason: string;
}

function buildConfigStatus(): EnvConfigStatus {
  if (parsed.success) {
    return { isReady: true, code: 'OK', reason: '' };
  }

  const fieldErrors = parsed.error.flatten().fieldErrors;
  if (fieldErrors.DATABASE_URL) {
    return {
      isReady: false,
      code: 'DATABASE_NOT_CONFIGURED',
      reason:
        'PostgreSQL is not configured for this deployment. Connect a PostgreSQL database (DATABASE_URL) in Vercel Project Settings -> Environment Variables, or launch Interactive Demo Mode.',
    };
  }

  return {
    isReady: false,
    code: 'DATABASE_NOT_CONFIGURED',
    reason:
      'Server authentication secret (JWT_SECRET, minimum 16 characters) is invalid. Configure JWT_SECRET in your environment variables.',
  };
}

export const configStatus: EnvConfigStatus = buildConfigStatus();

if (!parsed.success && !isVercelRuntime) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Check your .env file.');
}

const rawJwtSecret = process.env.JWT_SECRET?.trim() || '';

export const env = parsed.success
  ? {
      ...parsed.data,
      JWT_SECRET: parsed.data.JWT_SECRET.trim().length >= 16 ? parsed.data.JWT_SECRET.trim() : '',
    }
  : {
      NODE_ENV: (process.env.NODE_ENV === 'test' ? 'test' : 'production') as
        | 'development'
        | 'test'
        | 'production',
      PORT: Number(process.env.PORT) || 5000,
      DATABASE_URL: process.env.DATABASE_URL || '',
      JWT_SECRET: rawJwtSecret.length >= 16 ? rawJwtSecret : '',
      JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
      FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
    };
