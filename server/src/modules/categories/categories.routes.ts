import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as categoriesController from './categories.controller';
import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdParamsSchema,
  deleteCategoryQuerySchema,
  categoryQuerySchema,
} from './categories.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.CATEGORIES_VIEW),
  validate({ query: categoryQuerySchema }),
  categoriesController.list
);
router.post(
  '/',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validate({ body: createCategorySchema }),
  categoriesController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validate({ params: categoryIdParamsSchema, body: updateCategorySchema }),
  categoriesController.update
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.CATEGORIES_MANAGE),
  validate({ params: categoryIdParamsSchema, query: deleteCategoryQuerySchema }),
  categoriesController.remove
);

export const categoriesRoutes = router;
