import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as inventoryController from './inventory.controller';
import {
  createStockAdjustmentSchema,
  inventoryListQuerySchema,
  movementsQuerySchema,
} from './inventory.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  validate({ query: inventoryListQuerySchema }),
  inventoryController.listInventory
);

router.get(
  '/movements',
  requirePermission(PERMISSIONS.INVENTORY_VIEW),
  validate({ query: movementsQuerySchema }),
  inventoryController.listMovements
);

router.post(
  '/adjustments',
  requirePermission(PERMISSIONS.INVENTORY_ADJUST),
  validate({ body: createStockAdjustmentSchema }),
  inventoryController.createAdjustment
);

export const inventoryRoutes = router;
