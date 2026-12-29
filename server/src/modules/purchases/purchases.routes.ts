import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as purchasesController from './purchases.controller';
import {
  createPurchaseSchema,
  purchaseIdParamsSchema,
  purchasePaymentSchema,
  purchaseQuerySchema,
  receivePurchaseSchema,
  returnPurchaseSchema,
  updatePurchaseStatusSchema,
} from './purchases.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.PURCHASES_VIEW),
  validate({ query: purchaseQuerySchema }),
  purchasesController.list
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.PURCHASES_VIEW),
  validate({ params: purchaseIdParamsSchema }),
  purchasesController.getById
);
router.post(
  '/',
  requirePermission(PERMISSIONS.PURCHASES_MANAGE),
  validate({ body: createPurchaseSchema }),
  purchasesController.create
);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.PURCHASES_MANAGE),
  validate({ params: purchaseIdParamsSchema, body: updatePurchaseStatusSchema }),
  purchasesController.updateStatus
);
router.post(
  '/:id/receive',
  requirePermission(PERMISSIONS.PURCHASES_RECEIVE),
  validate({ params: purchaseIdParamsSchema, body: receivePurchaseSchema }),
  purchasesController.receive
);
router.post(
  '/:id/payments',
  requirePermission(PERMISSIONS.PURCHASES_PAY),
  validate({ params: purchaseIdParamsSchema, body: purchasePaymentSchema }),
  purchasesController.recordPayment
);
router.post(
  '/:id/return',
  requirePermission(PERMISSIONS.PURCHASES_RETURN),
  validate({ params: purchaseIdParamsSchema, body: returnPurchaseSchema }),
  purchasesController.processReturn
);

export const purchasesRoutes = router;
