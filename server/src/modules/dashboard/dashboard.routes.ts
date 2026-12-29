import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as dashboardController from './dashboard.controller';
import { dashboardQuerySchema } from './dashboard.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  validate({ query: dashboardQuerySchema }),
  dashboardController.overview
);

export const dashboardRoutes = router;
