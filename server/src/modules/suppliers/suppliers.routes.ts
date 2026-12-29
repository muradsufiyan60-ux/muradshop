import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as suppliersController from './suppliers.controller';
import {
  createSupplierSchema,
  supplierIdParamsSchema,
  supplierQuerySchema,
  updateSupplierSchema,
} from './suppliers.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.SUPPLIERS_VIEW),
  validate({ query: supplierQuerySchema }),
  suppliersController.list
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.SUPPLIERS_VIEW),
  validate({ params: supplierIdParamsSchema }),
  suppliersController.getById
);
router.post(
  '/',
  requirePermission(PERMISSIONS.SUPPLIERS_MANAGE),
  validate({ body: createSupplierSchema }),
  suppliersController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.SUPPLIERS_MANAGE),
  validate({ params: supplierIdParamsSchema, body: updateSupplierSchema }),
  suppliersController.update
);

export const suppliersRoutes = router;
