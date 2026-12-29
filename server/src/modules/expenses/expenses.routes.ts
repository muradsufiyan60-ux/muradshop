import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as expensesController from './expenses.controller';
import {
  createExpenseCategorySchema,
  createExpenseSchema,
  expenseIdParamsSchema,
  expenseQuerySchema,
  updateExpenseSchema,
} from './expenses.schema';

const router = Router();
router.use(authenticate);

router.get(
  '/categories',
  requirePermission(PERMISSIONS.EXPENSES_VIEW),
  expensesController.listCategories
);
router.post(
  '/categories',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validate({ body: createExpenseCategorySchema }),
  expensesController.createCategory
);

router.get(
  '/',
  requirePermission(PERMISSIONS.EXPENSES_VIEW),
  validate({ query: expenseQuerySchema }),
  expensesController.list
);
router.post(
  '/',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validate({ body: createExpenseSchema }),
  expensesController.create
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validate({ params: expenseIdParamsSchema, body: updateExpenseSchema }),
  expensesController.update
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validate({ params: expenseIdParamsSchema }),
  expensesController.remove
);

export const expensesRoutes = router;
