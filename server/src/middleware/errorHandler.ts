import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { env } from '../config/env';

interface PgLikeError {
  code?: string;
  detail?: string;
  constraint?: string;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.flatten(),
      },
    });
    return;
  }

  const bodyParseErr = err as { type?: string; status?: number } | undefined;
  if (bodyParseErr?.type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Invalid JSON request body',
      },
    });
    return;
  }

  const pgErr = err as PgLikeError | undefined;
  const nestedErr = (err as { errors?: PgLikeError[]; cause?: PgLikeError } | undefined);
  const errorCode = pgErr?.code || nestedErr?.cause?.code || nestedErr?.errors?.[0]?.code;

  if (errorCode === '42P01') {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_NOT_INITIALIZED',
        message:
          'Database tables have not been created yet. Run database migrations and seed data against your deployment database first.',
      },
    });
    return;
  }

  if (
    errorCode === 'ECONNREFUSED' ||
    errorCode === 'ENOTFOUND' ||
    errorCode === 'ETIMEDOUT' ||
    errorCode === 'EHOSTUNREACH' ||
    errorCode === '28P01' ||
    errorCode === '28000' ||
    errorCode === '57P01'
  ) {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'Unable to connect to the PostgreSQL database. Verify DATABASE_URL and ensure the database server is reachable.',
      },
    });
    return;
  }

  if (errorCode === '23505') {
    res.status(409).json({
      success: false,
      error: {
        code: 'UNIQUE_VIOLATION',
        message: 'A record with this unique value already exists.',
      },
    });
    return;
  }

  if (errorCode === '23503') {
    res.status(409).json({
      success: false,
      error: {
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'This record is referenced by other records and cannot be removed.',
      },
    });
    return;
  }

  if (errorCode === '23514') {
    res.status(400).json({
      success: false,
      error: {
        code: 'CONSTRAINT_VIOLATION',
        message: 'Operation violates a database integrity constraint.',
      },
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error('Unhandled server error:', err);
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected error occurred. Please try again later.'
          : err instanceof Error
            ? err.message
            : 'Internal server error',
    },
  });
}
