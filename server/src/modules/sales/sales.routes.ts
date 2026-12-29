import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as salesController from './sales.controller';
import {
  cancelSaleSchema,
  createSaleSchema,
  returnSaleSchema,
  saleIdParamsSchema,
  salePaymentSchema,
  saleQuerySchema,
} from './sales.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.SALES_VIEW),
  validate({ query: saleQuerySchema }),
  salesController.list
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.SALES_VIEW),
  validate({ params: saleIdParamsSchema }),
  salesController.getById
);
router.post(
  '/',
  requirePermission(PERMISSIONS.SALES_CREATE),
  validate({ body: createSaleSchema }),
  salesController.create
);
router.post(
  '/:id/payments',
  requirePermission(PERMISSIONS.CUSTOMERS_PAYMENTS),
  validate({ params: saleIdParamsSchema, body: salePaymentSchema }),
  salesController.recordPayment
);
router.post(
  '/:id/return',
  requirePermission(PERMISSIONS.SALES_REFUND),
  validate({ params: saleIdParamsSchema, body: returnSaleSchema }),
  salesController.processReturn
);
router.post(
  '/:id/cancel',
  requirePermission(PERMISSIONS.SALES_CANCEL),
  validate({ params: saleIdParamsSchema, body: cancelSaleSchema }),
  salesController.cancel
);

export const salesRoutes = router;
