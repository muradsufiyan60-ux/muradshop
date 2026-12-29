import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as customersController from './customers.controller';
import {
  createCustomerSchema,
  customerIdParamsSchema,
  customerPaymentSchema,
  customerQuerySchema,
  updateCustomerSchema,
} from './customers.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.CUSTOMERS_VIEW),
  validate({ query: customerQuerySchema }),
  customersController.list
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.CUSTOMERS_VIEW),
  validate({ params: customerIdParamsSchema }),
  customersController.getById
);
router.post(
  '/',
  requirePermission(PERMISSIONS.CUSTOMERS_MANAGE),
  validate({ body: createCustomerSchema }),
  customersController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.CUSTOMERS_MANAGE),
  validate({ params: customerIdParamsSchema, body: updateCustomerSchema }),
  customersController.update
);
router.post(
  '/:id/payments',
  requirePermission(PERMISSIONS.CUSTOMERS_PAYMENTS),
  validate({ params: customerIdParamsSchema, body: customerPaymentSchema }),
  customersController.recordPayment
);

export const customersRoutes = router;
