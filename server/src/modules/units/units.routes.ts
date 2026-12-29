import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as unitsController from './units.controller';
import { createUnitSchema, createConversionSchema, idParamSchema } from './units.schema';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.PRODUCTS_VIEW), unitsController.listUnits);
router.post(
  '/',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ body: createUnitSchema }),
  unitsController.createUnit
);

router.get('/conversions', requirePermission(PERMISSIONS.PRODUCTS_VIEW), unitsController.listConversions);
router.post(
  '/conversions',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ body: createConversionSchema }),
  unitsController.createConversion
);
router.delete(
  '/conversions/:id',
  requirePermission(PERMISSIONS.PRODUCTS_MANAGE),
  validate({ params: idParamSchema }),
  unitsController.deleteConversion
);

export const unitsRoutes = router;
