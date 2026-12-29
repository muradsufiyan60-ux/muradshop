import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAnyPermission, requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as usersController from './users.controller';
import {
  createUserSchema,
  idParamSchema,
  updateRolePermissionsSchema,
  updateUserSchema,
  usersQuerySchema,
} from './users.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/roles',
  requireAnyPermission(PERMISSIONS.USERS_VIEW, PERMISSIONS.ROLES_MANAGE),
  usersController.listRoles
);
router.put(
  '/roles/:id/permissions',
  requirePermission(PERMISSIONS.ROLES_MANAGE),
  validate({ params: idParamSchema, body: updateRolePermissionsSchema }),
  usersController.updateRolePermissions
);

router.get(
  '/',
  requirePermission(PERMISSIONS.USERS_VIEW),
  validate({ query: usersQuerySchema }),
  usersController.list
);
router.post(
  '/',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: createUserSchema }),
  usersController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ params: idParamSchema, body: updateUserSchema }),
  usersController.update
);

export const usersRoutes = router;
