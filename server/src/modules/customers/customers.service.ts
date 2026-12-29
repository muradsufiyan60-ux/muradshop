import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { customers, salePayments, sales } from '../../db/schema/index';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { addMoney, subtractMoney, toCents, fromCents } from '../../utils/money';
import { logActivity } from '../../utils/activityLogger';
import type { z } from 'zod';
import type {
  createCustomerSchema,
  customerPaymentSchema,
  customerQuerySchema,
  updateCustomerSchema,
} from './customers.schema';

type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
type CustomerQuery = z.infer<typeof customerQuerySchema>;
type CustomerPaymentInput = z.infer<typeof customerPaymentSchema>;

export async function listCustomers(query: CustomerQuery) {
  const conditions = [];
  if (query.customerType !== 'all') {
    conditions.push(eq(customers.customerType, query.customerType));
  }
  if (query.hasBalance === 'true') {
    conditions.push(sql`${customers.outstandingBalance} > 0`);
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(customers.fullName, pattern),
        ilike(customers.phone, pattern),
        ilike(customers.email, pattern)
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(customers)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select()
    .from(customers)
    .where(whereClause)
    .orderBy(asc(customers.customerType), asc(customers.fullName))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getCustomerProfile(id: number) {
  const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!customer) throw new NotFoundError('Customer not found');

  const salesHistory = await db
    .select()
    .from(sales)
    .where(eq(sales.customerId, id))
    .orderBy(desc(sales.saleDate))
    .limit(40);

  const payments = await db
    .select()
    .from(salePayments)
    .where(eq(salePayments.customerId, id))
    .orderBy(desc(salePayments.paymentDate))
    .limit(40);

  return {
    ...customer,
    sales: salesHistory,
    payments,
  };
}

export async function createCustomer(
  input: CreateCustomerInput,
  userId: number,
  ipAddress?: string
) {
  const [created] = await db
    .insert(customers)
    .values({
      fullName: input.fullName,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      customerType: input.customerType,
      isActive: input.isActive,
    })
    .returning();

  await logActivity({
    userId,
    action: 'CUSTOMER_CREATED',
    module: 'customers',
    entityType: 'customer',
    entityId: created.id,
    entityLabel: created.fullName,
    ipAddress,
  });

  return created;
}

export async function updateCustomer(
  id: number,
  input: UpdateCustomerInput,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Customer not found');

  const [updated] = await db
    .update(customers)
    .set({
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.customerType !== undefined ? { customerType: input.customerType } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(customers.id, id))
    .returning();

  await logActivity({
    userId,
    action: 'CUSTOMER_UPDATED',
    module: 'customers',
    entityType: 'customer',
    entityId: updated.id,
    entityLabel: updated.fullName,
    ipAddress,
  });

  return updated;
}

export async function recordCustomerPayment(
  customerId: number,
  input: CustomerPaymentInput,
  userId: number,
  ipAddress?: string
) {
  return db.transaction(async (tx) => {
    const lockedRes = await tx.execute(
      sql`SELECT id, full_name, outstanding_balance FROM customers WHERE id = ${customerId} FOR UPDATE`
    );
    const customerRow = lockedRes.rows[0] as
      | { id: number; full_name: string; outstanding_balance: string }
      | undefined;

    if (!customerRow) throw new NotFoundError('Customer not found');

    const outstandingCents = toCents(customerRow.outstanding_balance);
    const paymentCents = toCents(input.amount);

    if (outstandingCents <= 0) {
      throw new BadRequestError('Customer does not have an outstanding balance');
    }

    if (paymentCents > outstandingCents) {
      throw new BadRequestError(
        `Payment amount (${fromCents(paymentCents)}) exceeds outstanding balance (${customerRow.outstanding_balance})`
      );
    }

    // Allocate FIFO across customer's partially_paid sales
    const openSales = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.customerId, customerId), sql`${sales.balanceDue} > 0`))
      .orderBy(asc(sales.saleDate), asc(sales.id));

    let remainingCents = paymentCents;
    for (const s of openSales) {
      if (remainingCents <= 0) break;
      const dueCents = toCents(s.balanceDue);
      const applyCents = Math.min(dueCents, remainingCents);
      const applyStr = fromCents(applyCents);

      await tx.insert(salePayments).values({
        saleId: s.id,
        customerId,
        userId,
        amount: applyStr,
        paymentMethod: input.paymentMethod,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
      });

      const nextPaid = addMoney(s.paidAmount, applyStr);
      const nextDue = subtractMoney(s.balanceDue, applyStr);
      await tx
        .update(sales)
        .set({
          paidAmount: nextPaid,
          balanceDue: nextDue,
          status: toCents(nextDue) === 0 ? 'completed' : 'partially_paid',
          updatedAt: new Date(),
        })
        .where(eq(sales.id, s.id));

      remainingCents -= applyCents;
    }

    const nextCustomerBalance = subtractMoney(customerRow.outstanding_balance, fromCents(paymentCents));
    const [updatedCustomer] = await tx
      .update(customers)
      .set({
        outstandingBalance: nextCustomerBalance,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, customerId))
      .returning();

    await logActivity(
      {
        userId,
        action: 'CUSTOMER_PAYMENT_RECORDED',
        module: 'customers',
        entityType: 'customer',
        entityId: customerId,
        entityLabel: customerRow.full_name,
        details: { amount: fromCents(paymentCents), method: input.paymentMethod },
        ipAddress,
      },
      tx
    );

    return updatedCustomer;
  });
}
