import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  products,
  productUnits,
  stockAdjustments,
  stockBatches,
  stockMovements,
  suppliers,
} from '../../db/schema/index';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { subtractQty, toMilliQty } from '../../utils/money';
import { generateDocumentCode } from '../../utils/sequence';
import { logActivity } from '../../utils/activityLogger';
import type { z } from 'zod';
import type { batchesQuerySchema } from './batches.schema';

type BatchesQuery = z.infer<typeof batchesQuerySchema>;

function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function listBatches(query: BatchesQuery) {
  const today = new Date().toISOString().slice(0, 10);
  const in7 = addDaysIso(7);
  const in30 = addDaysIso(30);
  const in60 = addDaysIso(60);

  const conditions = [];

  if (query.productId) {
    conditions.push(eq(stockBatches.productId, query.productId));
  }
  if (query.status !== 'all') {
    conditions.push(eq(stockBatches.status, query.status));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(stockBatches.batchNumber, pattern),
        ilike(products.name, pattern),
        ilike(products.sku, pattern)
      )!
    );
  }

  if (query.expiryWindow === 'expired') {
    conditions.push(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} < ${today} AND ${stockBatches.quantityRemaining} > 0`
    );
  } else if (query.expiryWindow === 'expiring_7') {
    conditions.push(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in7} AND ${stockBatches.quantityRemaining} > 0`
    );
  } else if (query.expiryWindow === 'expiring_30') {
    conditions.push(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in30} AND ${stockBatches.quantityRemaining} > 0`
    );
  } else if (query.expiryWindow === 'expiring_60') {
    conditions.push(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in60} AND ${stockBatches.quantityRemaining} > 0`
    );
  } else if (query.expiryWindow === 'no_expiry') {
    conditions.push(sql`${stockBatches.expirationDate} IS NULL`);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(stockBatches)
    .innerJoin(products, eq(stockBatches.productId, products.id))
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: stockBatches.id,
      batchNumber: stockBatches.batchNumber,
      productId: stockBatches.productId,
      productName: products.name,
      productSku: products.sku,
      unitAbbr: productUnits.abbreviation,
      supplierId: stockBatches.supplierId,
      supplierName: suppliers.name,
      quantityReceived: stockBatches.quantityReceived,
      quantityRemaining: stockBatches.quantityRemaining,
      unitCost: stockBatches.unitCost,
      purchaseDate: stockBatches.purchaseDate,
      manufacturingDate: stockBatches.manufacturingDate,
      expirationDate: stockBatches.expirationDate,
      status: stockBatches.status,
      createdAt: stockBatches.createdAt,
    })
    .from(stockBatches)
    .innerJoin(products, eq(stockBatches.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .leftJoin(suppliers, eq(stockBatches.supplierId, suppliers.id))
    .where(whereClause)
    .orderBy(sql`${stockBatches.expirationDate} ASC NULLS LAST`, asc(stockBatches.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getExpirationSummary() {
  const today = new Date().toISOString().slice(0, 10);
  const in7 = addDaysIso(7);
  const in30 = addDaysIso(30);
  const in60 = addDaysIso(60);

  const [counts] = await db
    .select({
      expiredCount: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} < ${today} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} != 'depleted')::int`,
      expiring7Count: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in7} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
      expiring30Count: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in30} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
      expiring60Count: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} >= ${today} AND ${stockBatches.expirationDate} <= ${in60} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
    })
    .from(stockBatches);

  return counts;
}

export async function updateBatchStatus(
  batchId: number,
  input: { status: 'active' | 'expired' | 'quarantined'; reason: string },
  userId: number,
  ipAddress?: string
) {
  return db.transaction(async (tx) => {
    const [batch] = await tx
      .select()
      .from(stockBatches)
      .where(eq(stockBatches.id, batchId))
      .limit(1);

    if (!batch) {
      throw new NotFoundError('Stock batch not found');
    }

    if (batch.status === 'depleted') {
      throw new BadRequestError('Cannot change status of a depleted batch');
    }

    const lockedRes = await tx.execute(
      sql`SELECT id, name, current_stock FROM products WHERE id = ${batch.productId} FOR UPDATE`
    );
    const productRow = lockedRes.rows[0] as
      | { id: number; name: string; current_stock: string }
      | undefined;

    if (!productRow) {
      throw new NotFoundError('Associated product not found');
    }

    const remMilli = toMilliQty(batch.quantityRemaining);

    // Writing off an active batch to expired/quarantined deducts remaining sellable stock
    if (batch.status === 'active' && input.status !== 'active' && remMilli > 0) {
      const nextProductStock = subtractQty(productRow.current_stock, batch.quantityRemaining);
      if (toMilliQty(nextProductStock) < 0) {
        throw new BadRequestError('Product stock cannot become negative when writing off batch');
      }

      await tx
        .update(products)
        .set({ currentStock: nextProductStock, updatedAt: new Date() })
        .where(eq(products.id, productRow.id));

      const adjNo = generateDocumentCode('EXP');
      await tx.insert(stockAdjustments).values({
        adjustmentNumber: adjNo,
        productId: productRow.id,
        batchId: batch.id,
        adjustmentType: input.status === 'expired' ? 'expired' : 'deduction',
        quantity: batch.quantityRemaining,
        previousStock: productRow.current_stock,
        newStock: nextProductStock,
        reason: input.reason,
        userId,
      });

      await tx.insert(stockMovements).values({
        productId: productRow.id,
        batchId: batch.id,
        movementType: input.status === 'expired' ? 'expired' : 'adjustment_out',
        quantity: batch.quantityRemaining,
        previousStock: productRow.current_stock,
        newStock: nextProductStock,
        referenceType: 'stock_batch',
        referenceId: batch.id,
        referenceCode: batch.batchNumber,
        userId,
        reason: input.reason,
      });

      await tx
        .update(stockBatches)
        .set({
          quantityRemaining: '0.000',
          status: input.status,
          updatedAt: new Date(),
        })
        .where(eq(stockBatches.id, batch.id));
    } else {
      await tx
        .update(stockBatches)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(stockBatches.id, batch.id));
    }

    await logActivity(
      {
        userId,
        action: 'BATCH_STATUS_UPDATED',
        module: 'batches',
        entityType: 'stock_batch',
        entityId: batch.id,
        entityLabel: `${batch.batchNumber} (${productRow.name})`,
        details: { fromStatus: batch.status, toStatus: input.status, reason: input.reason },
        ipAddress,
      },
      tx
    );

    const [updated] = await tx
      .select()
      .from(stockBatches)
      .where(eq(stockBatches.id, batchId))
      .limit(1);
    return updated;
  });
}
