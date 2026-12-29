import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { configStatus, env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimiter';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { checkDatabaseConnection } from './db/index';
import { ensureDatabaseReady, hasAnyUsers } from './db/bootstrap';
import { authRoutes } from './modules/auth/auth.routes';
import { categoriesRoutes } from './modules/categories/categories.routes';
import { unitsRoutes } from './modules/units/units.routes';
import { productsRoutes } from './modules/products/products.routes';
import { inventoryRoutes } from './modules/inventory/inventory.routes';
import { batchesRoutes } from './modules/batches/batches.routes';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes';
import { suppliersRoutes } from './modules/suppliers/suppliers.routes';
import { customersRoutes } from './modules/customers/customers.routes';
import { purchasesRoutes } from './modules/purchases/purchases.routes';
import { salesRoutes } from './modules/sales/sales.routes';
import { expensesRoutes } from './modules/expenses/expenses.routes';
import { reportsRoutes } from './modules/reports/reports.routes';
import { usersRoutes } from './modules/users/users.routes';
import { notificationsRoutes } from './modules/notifications/notifications.routes';
import { activityLogsRoutes } from './modules/activity-logs/activityLogs.routes';
import { settingsRoutes } from './modules/settings/settings.routes';

function buildAllowedOrigins(): Set<string> {
  const origins = new Set(
    env.FRONTEND_URL.split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  );
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host?.trim()) {
      const normalized = host.trim();
      origins.add(normalized.startsWith('http') ? normalized : `https://${normalized}`);
    }
  }
  return origins;
}

export function createApp() {
  const app = express();
  const allowedOrigins = buildAllowedOrigins();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.use('/api', apiRateLimiter);

  app.use('/api', async (_req, res, next) => {
    if (!configStatus.isReady) {
      res.status(503).json({
        success: false,
        error: {
          code: configStatus.code,
          message: configStatus.reason,
        },
      });
      return;
    }
    try {
      await ensureDatabaseReady();
      next();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api', (_req, res) => {
    res.json({
      success: true,
      data: {
        service: 'amano-suq-api',
        health: '/api/health',
      },
    });
  });

  app.get('/api/health', async (_req, res, next) => {
    try {
      await checkDatabaseConnection();
      const anyUsers = await hasAnyUsers();
      res.json({
        success: true,
        data: {
          status: 'ok',
          service: 'amano-suq-api',
          database: 'connected',
          needsSetup: !anyUsers,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/units', unitsRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/batches', batchesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/suppliers', suppliersRoutes);
  app.use('/api/customers', customersRoutes);
  app.use('/api/purchases', purchasesRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/expenses', expensesRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/activity-logs', activityLogsRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
