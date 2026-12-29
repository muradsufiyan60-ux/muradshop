import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { expenseCategories, expenses, users } from '../../db/schema/index';
import { NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { logActivity } from '../../utils/activityLogger';
import type { z } from 'zod';
import type {
  createExpenseCategorySchema,
  createExpenseSchema,
  expenseQuerySchema,
  updateExpenseSchema,
} from './expenses.schema';

type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
type ExpenseQuery = z.infer<typeof expenseQuerySchema>;

export async function listExpenseCategories() {
  return db.select().from(expenseCategories).orderBy(asc(expenseCategories.name));
}

export async function createExpenseCategory(input: z.infer<typeof createExpenseCategorySchema>) {
  const [created] = await db
    .insert(expenseCategories)
    .values({
      name: input.name,
      description: input.description ?? null,
      isSystem: false,
    })
    .returning();
  return created;
}

export async function listExpenses(query: ExpenseQuery) {
  const conditions = [];
  if (query.expenseCategoryId) {
    conditions.push(eq(expenses.expenseCategoryId, query.expenseCategoryId));
  }
  if (query.paymentMethod && query.paymentMethod !== 'all') {
    conditions.push(eq(expenses.paymentMethod, query.paymentMethod));
  }
  if (query.startDate) conditions.push(gte(expenses.expenseDate, query.startDate));
  if (query.endDate) conditions.push(lte(expenses.expenseDate, query.endDate));
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(ilike(expenses.description, pattern), ilike(expenses.notes, pattern))!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total, totalAmount }] = await db
    .select({
      total: sql<number>`count(*)::int`,
      totalAmount: sql<string>`COALESCE(ROUND(SUM(${expenses.amount})::numeric, 2), 0)::text`,
    })
    .from(expenses)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: expenses.id,
      expenseCategoryId: expenses.expenseCategoryId,
      categoryName: expenseCategories.name,
      description: expenses.description,
      amount: expenses.amount,
      paymentMethod: expenses.paymentMethod,
      expenseDate: expenses.expenseDate,
      recordedById: expenses.recordedById,
      recordedByName: users.fullName,
      notes: expenses.notes,
      attachmentUrl: expenses.attachmentUrl,
      attachmentName: expenses.attachmentName,
      createdAt: expenses.createdAt,
    })
    .from(expenses)
    .innerJoin(expenseCategories, eq(expenses.expenseCategoryId, expenseCategories.id))
    .innerJoin(users, eq(expenses.recordedById, users.id))
    .where(whereClause)
    .orderBy(desc(expenses.expenseDate), desc(expenses.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    totalAmount,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createExpense(
  input: CreateExpenseInput,
  userId: number,
  ipAddress?: string
) {
  const [cat] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, input.expenseCategoryId))
    .limit(1);
  if (!cat) throw new NotFoundError('Expense category not found');

  const [created] = await db
    .insert(expenses)
    .values({
      expenseCategoryId: input.expenseCategoryId,
      description: input.description,
      amount: input.amount.toFixed(2),
      paymentMethod: input.paymentMethod,
      expenseDate: input.expenseDate,
      recordedById: userId,
      notes: input.notes ?? null,
      attachmentUrl: input.attachmentUrl ?? null,
      attachmentName: input.attachmentName ?? null,
    })
    .returning();

  await logActivity({
    userId,
    action: 'EXPENSE_RECORDED',
    module: 'expenses',
    entityType: 'expense',
    entityId: created.id,
    entityLabel: `${cat.name}: ${created.description}`,
    details: { amount: created.amount, expenseDate: created.expenseDate },
    ipAddress,
  });

  return created;
}

export async function updateExpense(
  id: number,
  input: UpdateExpenseInput,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(expenses).where(eq(expenses.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Expense record not found');

  if (input.expenseCategoryId) {
    const [cat] = await db
      .select({ id: expenseCategories.id })
      .from(expenseCategories)
      .where(eq(expenseCategories.id, input.expenseCategoryId))
      .limit(1);
    if (!cat) throw new NotFoundError('Expense category not found');
  }

  const [updated] = await db
    .update(expenses)
    .set({
      ...(input.expenseCategoryId !== undefined
        ? { expenseCategoryId: input.expenseCategoryId }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.amount !== undefined ? { amount: input.amount.toFixed(2) } : {}),
      ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
      ...(input.expenseDate !== undefined ? { expenseDate: input.expenseDate } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.attachmentUrl !== undefined ? { attachmentUrl: input.attachmentUrl } : {}),
      ...(input.attachmentName !== undefined ? { attachmentName: input.attachmentName } : {}),
      updatedAt: new Date(),
    })
    .where(eq(expenses.id, id))
    .returning();

  await logActivity({
    userId,
    action: 'EXPENSE_UPDATED',
    module: 'expenses',
    entityType: 'expense',
    entityId: updated.id,
    entityLabel: updated.description,
    ipAddress,
  });

  return updated;
}

export async function deleteExpense(id: number, userId: number, ipAddress?: string) {
  const [deleted] = await db.delete(expenses).where(eq(expenses.id, id)).returning();
  if (!deleted) throw new NotFoundError('Expense record not found');

  await logActivity({
    userId,
    action: 'EXPENSE_DELETED',
    module: 'expenses',
    entityType: 'expense',
    entityId: id,
    entityLabel: deleted.description,
    details: { amount: deleted.amount },
    ipAddress,
  });
}
