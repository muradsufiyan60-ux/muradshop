import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as reportsController from './reports.controller';
import { reportsQuerySchema } from './reports.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/sales',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  validate({ query: reportsQuerySchema }),
  reportsController.salesReport
);
router.get(
  '/purchases',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  validate({ query: reportsQuerySchema }),
  reportsController.purchaseReport
);
router.get(
  '/inventory',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  validate({ query: reportsQuerySchema }),
  reportsController.inventoryReport
);
router.get(
  '/financial',
  requirePermission(PERMISSIONS.REPORTS_FINANCIAL),
  validate({ query: reportsQuerySchema }),
  reportsController.financialReport
);

export const reportsRoutes = router;
