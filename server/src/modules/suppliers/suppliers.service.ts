import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import { purchasePayments, purchases, suppliers } from '../../db/schema/index';
import { NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { logActivity } from '../../utils/activityLogger';
import type { z } from 'zod';
import type {
  createSupplierSchema,
  supplierQuerySchema,
  updateSupplierSchema,
} from './suppliers.schema';

type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
type SupplierQuery = z.infer<typeof supplierQuerySchema>;

export async function listSuppliers(query: SupplierQuery) {
  const conditions = [];
  if (query.status !== 'all') {
    conditions.push(eq(suppliers.status, query.status));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(suppliers.name, pattern),
        ilike(suppliers.contactPerson, pattern),
        ilike(suppliers.phone, pattern),
        ilike(suppliers.email, pattern)
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(suppliers)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select()
    .from(suppliers)
    .where(whereClause)
    .orderBy(asc(suppliers.name))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getSupplierProfile(id: number) {
  const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  if (!supplier) throw new NotFoundError('Supplier not found');

  const purchaseHistory = await db
    .select()
    .from(purchases)
    .where(eq(purchases.supplierId, id))
    .orderBy(desc(purchases.orderDate))
    .limit(30);

  const payments = await db
    .select()
    .from(purchasePayments)
    .where(eq(purchasePayments.supplierId, id))
    .orderBy(desc(purchasePayments.paymentDate))
    .limit(30);

  return {
    ...supplier,
    purchases: purchaseHistory,
    payments,
  };
}

export async function createSupplier(
  input: CreateSupplierInput,
  userId: number,
  ipAddress?: string
) {
  const [created] = await db
    .insert(suppliers)
    .values({
      name: input.name,
      contactPerson: input.contactPerson ?? null,
      phone: input.phone,
      email: input.email ?? null,
      address: input.address ?? null,
      businessDescription: input.businessDescription ?? null,
      status: input.status,
    })
    .returning();

  await logActivity({
    userId,
    action: 'SUPPLIER_CREATED',
    module: 'suppliers',
    entityType: 'supplier',
    entityId: created.id,
    entityLabel: created.name,
    ipAddress,
  });

  return created;
}

export async function updateSupplier(
  id: number,
  input: UpdateSupplierInput,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Supplier not found');

  const [updated] = await db
    .update(suppliers)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.businessDescription !== undefined
        ? { businessDescription: input.businessDescription }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(suppliers.id, id))
    .returning();

  await logActivity({
    userId,
    action: 'SUPPLIER_UPDATED',
    module: 'suppliers',
    entityType: 'supplier',
    entityId: updated.id,
    entityLabel: updated.name,
    ipAddress,
  });

  return updated;
}
