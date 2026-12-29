import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as batchesController from './batches.controller';
import {
  batchesQuerySchema,
  batchIdParamSchema,
  updateBatchStatusSchema,
} from './batches.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.BATCHES_VIEW),
  validate({ query: batchesQuerySchema }),
  batchesController.list
);
router.get('/summary', requirePermission(PERMISSIONS.BATCHES_VIEW), batchesController.summary);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.BATCHES_MANAGE),
  validate({ params: batchIdParamSchema, body: updateBatchStatusSchema }),
  batchesController.updateStatus
);

export const batchesRoutes = router;
