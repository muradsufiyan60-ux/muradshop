import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  businessSettings,
  categories,
  productUnits,
  products,
  stockAdjustments,
  stockBatches,
  stockMovements,
  users,
} from '../../db/schema/index';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { resolveUnitMultiplier } from '../../utils/unitConversion';
import { addQty, fromMilliQty, multiplyQty, subtractQty, toMilliQty } from '../../utils/money';
import { generateDocumentCode } from '../../utils/sequence';
import { logActivity } from '../../utils/activityLogger';
import { PERMISSIONS } from '../../config/constants';
import type { z } from 'zod';
import type {
  createStockAdjustmentSchema,
  inventoryListQuerySchema,
  movementsQuerySchema,
} from './inventory.schema';

type AdjustmentInput = z.infer<typeof createStockAdjustmentSchema>;
type MovementsQuery = z.infer<typeof movementsQuerySchema>;
type InventoryQuery = z.infer<typeof inventoryListQuerySchema>;

export async function listInventory(query: InventoryQuery) {
  const conditions = [sql`${products.status} != 'archived'`];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.sku, pattern),
        ilike(products.barcode, pattern)
      )!
    );
  }

  if (query.categoryId) {
    conditions.push(eq(products.categoryId, query.categoryId));
  }

  if (query.stockStatus === 'out_of_stock') {
    conditions.push(sql`${products.currentStock} <= 0`);
  } else if (query.stockStatus === 'low_stock') {
    conditions.push(
      sql`${products.currentStock} > 0 AND ${products.currentStock} <= ${products.minStockLevel}`
    );
  } else if (query.stockStatus === 'in_stock') {
    conditions.push(sql`${products.currentStock} > ${products.minStockLevel}`);
  }

  const whereClause = and(...conditions);
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(products)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      categoryName: categories.name,
      baseUnitAbbr: productUnits.abbreviation,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      stockValue: sql<string>`ROUND((${products.currentStock} * ${products.purchasePrice})::numeric, 2)::text`,
      trackExpiration: products.trackExpiration,
      status: products.status,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(whereClause)
    .orderBy(asc(products.currentStock), asc(products.name))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createStockAdjustment(
  input: AdjustmentInput,
  user: { id: number; canOverrideNegativeStock: boolean; permissions: string[] },
  ipAddress?: string
) {
  return db.transaction(async (tx) => {
    const lockedRes = await tx.execute(
      sql`SELECT id, name, sku, base_unit_id, purchase_price, current_stock, track_expiration FROM products WHERE id = ${input.productId} FOR UPDATE`
    );
    const lockedRow = lockedRes.rows[0] as
      | {
          id: number;
          name: string;
          sku: string;
          base_unit_id: number;
          purchase_price: string;
          current_stock: string;
          track_expiration: boolean;
        }
      | undefined;

    if (!lockedRow) {
      throw new NotFoundError('Product not found');
    }

    const fromUnitId = input.unitId ?? lockedRow.base_unit_id;
    const multiplier = await resolveUnitMultiplier(
      tx,
      lockedRow.id,
      fromUnitId,
      lockedRow.base_unit_id
    );
    const baseQty = multiplyQty(input.quantity, multiplier);

    const isAddition = input.adjustmentType === 'addition';
    const isTransfer = input.adjustmentType === 'transfer';

    let newStock = lockedRow.current_stock;
    let movementType: string;

    if (isTransfer) {
      if (!input.locationFrom || !input.locationTo) {
        throw new BadRequestError('Source and destination locations are required for stock transfers');
      }
      movementType = 'transfer_out';
      // Transfer logs location movement without changing aggregate store stock unless transferring out
      // Here we log the internal transfer cleanly while keeping total stock accurate
    } else if (isAddition) {
      newStock = addQty(lockedRow.current_stock, baseQty);
      movementType = 'adjustment_in';
    } else if (input.adjustmentType === 'correction') {
      // Correction sets exact stock level to `baseQty` or adjusts delta? Wait: let's support setting stock or explicit direction;
      // Wait: since schema says quantity > 0, let's treat correction as setting new stock = baseQty!
      const diffMilli = toMilliQty(baseQty) - toMilliQty(lockedRow.current_stock);
      if (diffMilli === 0) {
        throw new BadRequestError('Corrected stock matches the current stock quantity');
      }
      newStock = baseQty;
      movementType = diffMilli > 0 ? 'adjustment_in' : 'adjustment_out';
    } else {
      newStock = subtractQty(lockedRow.current_stock, baseQty);
      movementType =
        input.adjustmentType === 'damaged'
          ? 'damaged'
          : input.adjustmentType === 'expired'
            ? 'expired'
            : 'adjustment_out';
    }

    if (toMilliQty(newStock) < 0) {
      const [settings] = await tx.select().from(businessSettings).limit(1);
      const allowNegative =
        Boolean(settings?.allowNegativeStock) &&
        (user.canOverrideNegativeStock ||
          user.permissions.includes(PERMISSIONS.INVENTORY_OVERRIDE_NEGATIVE));
      if (!allowNegative) {
        throw new BadRequestError(
          `Insufficient stock for ${lockedRow.name}. Available: ${lockedRow.current_stock}, requested deduction: ${baseQty}`
        );
      }
    }

    if (!isTransfer && newStock !== lockedRow.current_stock) {
      await tx
        .update(products)
        .set({ currentStock: newStock, updatedAt: new Date() })
        .where(eq(products.id, lockedRow.id));
    }

    let resolvedBatchId: number | null = input.batchId ?? null;

    if (isAddition) {
      if (resolvedBatchId) {
        const [batch] = await tx
          .select()
          .from(stockBatches)
          .where(and(eq(stockBatches.id, resolvedBatchId), eq(stockBatches.productId, lockedRow.id)))
          .limit(1);
        if (!batch) throw new NotFoundError('Selected batch not found for this product');

        await tx
          .update(stockBatches)
          .set({
            quantityRemaining: addQty(batch.quantityRemaining, baseQty),
            status: 'active',
            updatedAt: new Date(),
          })
          .where(eq(stockBatches.id, batch.id));
      } else {
        const [newBatch] = await tx
          .insert(stockBatches)
          .values({
            batchNumber: input.batchNumber?.trim() || generateDocumentCode('ADJ-B'),
            productId: lockedRow.id,
            quantityReceived: baseQty,
            quantityRemaining: baseQty,
            unitCost: lockedRow.purchase_price,
            purchaseDate: new Date().toISOString().slice(0, 10),
            expirationDate:
              lockedRow.track_expiration && input.expirationDate ? input.expirationDate : null,
            status: 'active',
          })
          .returning();
        resolvedBatchId = newBatch.id;
      }
    } else if (!isTransfer && (input.adjustmentType === 'deduction' || input.adjustmentType === 'damaged' || input.adjustmentType === 'expired')) {
      let remainingToDeductMilli = toMilliQty(baseQty);
      if (resolvedBatchId) {
        const [batch] = await tx
          .select()
          .from(stockBatches)
          .where(and(eq(stockBatches.id, resolvedBatchId), eq(stockBatches.productId, lockedRow.id)))
          .limit(1);
        if (!batch) throw new NotFoundError('Selected batch not found');

        const availMilli = toMilliQty(batch.quantityRemaining);
        if (availMilli < remainingToDeductMilli) {
          throw new BadRequestError('Insufficient remaining quantity in the selected batch');
        }
        const nextBatchMilli = availMilli - remainingToDeductMilli;
        await tx
          .update(stockBatches)
          .set({
            quantityRemaining: fromMilliQty(nextBatchMilli),
            status:
              input.adjustmentType === 'expired'
                ? 'expired'
                : nextBatchMilli === 0
                  ? 'depleted'
                  : batch.status,
            updatedAt: new Date(),
          })
          .where(eq(stockBatches.id, batch.id));
      } else {
        // Deduct across active batches FEFO
        const activeBatches = await tx
          .select()
          .from(stockBatches)
          .where(
            and(
              eq(stockBatches.productId, lockedRow.id),
              sql`${stockBatches.quantityRemaining} > 0`
            )
          )
          .orderBy(sql`${stockBatches.expirationDate} ASC NULLS LAST`, asc(stockBatches.id));

        for (const batch of activeBatches) {
          if (remainingToDeductMilli <= 0) break;
          const availMilli = toMilliQty(batch.quantityRemaining);
          const takeMilli = Math.min(availMilli, remainingToDeductMilli);
          const nextBatchMilli = availMilli - takeMilli;

          await tx
            .update(stockBatches)
            .set({
              quantityRemaining: fromMilliQty(nextBatchMilli),
              status: nextBatchMilli === 0 ? 'depleted' : batch.status,
              updatedAt: new Date(),
            })
            .where(eq(stockBatches.id, batch.id));

          remainingToDeductMilli -= takeMilli;
        }
      }
    }

    const adjustmentNumber = generateDocumentCode('ADJ');
    const movementQty =
      input.adjustmentType === 'correction'
        ? fromMilliQty(Math.abs(toMilliQty(newStock) - toMilliQty(lockedRow.current_stock)))
        : baseQty;

    const [adjustment] = await tx
      .insert(stockAdjustments)
      .values({
        adjustmentNumber,
        productId: lockedRow.id,
        batchId: resolvedBatchId,
        adjustmentType: input.adjustmentType,
        locationFrom: input.locationFrom ?? null,
        locationTo: input.locationTo ?? null,
        quantity: movementQty,
        previousStock: lockedRow.current_stock,
        newStock,
        reason: input.reason,
        userId: user.id,
      })
      .returning();

    await tx.insert(stockMovements).values({
      productId: lockedRow.id,
      batchId: resolvedBatchId,
      movementType,
      quantity: movementQty,
      previousStock: lockedRow.current_stock,
      newStock,
      referenceType: 'stock_adjustment',
      referenceId: adjustment.id,
      referenceCode: adjustmentNumber,
      userId: user.id,
      reason: isTransfer
        ? `Transfer from ${input.locationFrom} to ${input.locationTo}: ${input.reason}`
        : input.reason,
    });

    await logActivity(
      {
        userId: user.id,
        action: 'STOCK_ADJUSTED',
        module: 'inventory',
        entityType: 'product',
        entityId: lockedRow.id,
        entityLabel: `${lockedRow.name} (${adjustmentNumber})`,
        details: {
          adjustmentType: input.adjustmentType,
          previousStock: lockedRow.current_stock,
          newStock,
          reason: input.reason,
        },
        ipAddress,
      },
      tx
    );

    return adjustment;
  });
}

export async function listStockMovements(query: MovementsQuery) {
  const conditions = [];

  if (query.productId) {
    conditions.push(eq(stockMovements.productId, query.productId));
  }
  if (query.movementType && query.movementType !== 'all') {
    conditions.push(eq(stockMovements.movementType, query.movementType));
  }
  if (query.startDate) {
    conditions.push(gte(stockMovements.createdAt, new Date(query.startDate)));
  }
  if (query.endDate) {
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);
    conditions.push(lte(stockMovements.createdAt, end));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.sku, pattern),
        ilike(stockMovements.referenceCode, pattern),
        ilike(stockMovements.reason, pattern)
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(stockMovements)
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: stockMovements.id,
      productId: stockMovements.productId,
      productName: products.name,
      productSku: products.sku,
      unitAbbr: productUnits.abbreviation,
      batchId: stockMovements.batchId,
      batchNumber: stockBatches.batchNumber,
      movementType: stockMovements.movementType,
      quantity: stockMovements.quantity,
      previousStock: stockMovements.previousStock,
      newStock: stockMovements.newStock,
      referenceType: stockMovements.referenceType,
      referenceId: stockMovements.referenceId,
      referenceCode: stockMovements.referenceCode,
      userId: stockMovements.userId,
      userName: users.fullName,
      reason: stockMovements.reason,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .innerJoin(users, eq(stockMovements.userId, users.id))
    .leftJoin(stockBatches, eq(stockMovements.batchId, stockBatches.id))
    .where(whereClause)
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}
