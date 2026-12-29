import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as productsController from './products.controller';
import {
  createProductSchema,
  updateProductSchema,
  productQuerySchema,
  importProductsSchema,
  productIdParamsSchema,
} from './products.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.PRODUCTS_VIEW),
  validate({ query: productQuerySchema }),
  productsController.list
);
router.get(
  '/export',
  requirePermission(PERMISSIONS.PRODUCTS_IMPORT_EXPORT),
  productsController.exportBulk
);
router.post(
  '/import',
  requirePermission(PERMISSIONS.PRODUCTS_IMPORT_EXPORT),
  validate({ body: importProductsSchema }),
  productsController.importBulk
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.PRODUCTS_VIEW),
  validate({ params: productIdParamsSchema }),
  productsController.getById
);
router.post(
  '/',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ body: createProductSchema }),
  productsController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ params: productIdParamsSchema, body: updateProductSchema }),
  productsController.update
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ params: productIdParamsSchema }),
  productsController.remove
);

export const productsRoutes = router;
