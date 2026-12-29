import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  products,
  productUnits,
  purchaseItems,
  purchasePayments,
  purchases,
  stockBatches,
  stockMovements,
  suppliers,
  users,
} from '../../db/schema/index';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import {
  addMoney,
  addQty,
  fromCents,
  multiplyMoney,
  multiplyQty,
  subtractMoney,
  subtractQty,
  toCents,
  toMilliQty,
} from '../../utils/money';
import { resolveUnitMultiplier } from '../../utils/unitConversion';
import { generateDocumentCode } from '../../utils/sequence';
import { logActivity } from '../../utils/activityLogger';
import type { z } from 'zod';
import type {
  createPurchaseSchema,
  purchasePaymentSchema,
  purchaseQuerySchema,
  receivePurchaseSchema,
  returnPurchaseSchema,
} from './purchases.schema';

type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;
type ReturnPurchaseInput = z.infer<typeof returnPurchaseSchema>;
type PurchasePaymentInput = z.infer<typeof purchasePaymentSchema>;
type PurchaseQuery = z.infer<typeof purchaseQuerySchema>;

export async function listPurchases(query: PurchaseQuery) {
  const conditions = [];
  if (query.supplierId) conditions.push(eq(purchases.supplierId, query.supplierId));
  if (query.status !== 'all') conditions.push(eq(purchases.status, query.status));
  if (query.startDate) conditions.push(gte(purchases.orderDate, new Date(query.startDate)));
  if (query.endDate) {
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);
    conditions.push(lte(purchases.orderDate, end));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(ilike(purchases.purchaseNumber, pattern), ilike(suppliers.name, pattern))!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      userId: purchases.userId,
      userName: users.fullName,
      status: purchases.status,
      orderDate: purchases.orderDate,
      expectedDate: purchases.expectedDate,
      receivedDate: purchases.receivedDate,
      subtotal: purchases.subtotal,
      discountAmount: purchases.discountAmount,
      additionalCosts: purchases.additionalCosts,
      totalCost: purchases.totalCost,
      paidAmount: purchases.paidAmount,
      balanceDue: purchases.balanceDue,
      createdAt: purchases.createdAt,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .innerJoin(users, eq(purchases.userId, users.id))
    .where(whereClause)
    .orderBy(desc(purchases.orderDate), desc(purchases.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getPurchaseById(id: number) {
  const [purchase] = await db
    .select({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      supplierPhone: suppliers.phone,
      userId: purchases.userId,
      userName: users.fullName,
      status: purchases.status,
      orderDate: purchases.orderDate,
      expectedDate: purchases.expectedDate,
      receivedDate: purchases.receivedDate,
      subtotal: purchases.subtotal,
      discountAmount: purchases.discountAmount,
      additionalCosts: purchases.additionalCosts,
      totalCost: purchases.totalCost,
      paidAmount: purchases.paidAmount,
      balanceDue: purchases.balanceDue,
      notes: purchases.notes,
      createdAt: purchases.createdAt,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .innerJoin(users, eq(purchases.userId, users.id))
    .where(eq(purchases.id, id))
    .limit(1);

  if (!purchase) throw new NotFoundError('Purchase order not found');

  const items = await db
    .select({
      id: purchaseItems.id,
      purchaseId: purchaseItems.purchaseId,
      productId: purchaseItems.productId,
      productName: products.name,
      productSku: products.sku,
      unitId: purchaseItems.unitId,
      unitName: productUnits.name,
      unitAbbr: productUnits.abbreviation,
      quantityOrdered: purchaseItems.quantityOrdered,
      quantityReceived: purchaseItems.quantityReceived,
      quantityReturned: purchaseItems.quantityReturned,
      baseMultiplier: purchaseItems.baseMultiplier,
      unitPurchasePrice: purchaseItems.unitPurchasePrice,
      lineTotal: purchaseItems.lineTotal,
      batchNumber: purchaseItems.batchNumber,
      manufacturingDate: purchaseItems.manufacturingDate,
      expirationDate: purchaseItems.expirationDate,
    })
    .from(purchaseItems)
    .innerJoin(products, eq(purchaseItems.productId, products.id))
    .innerJoin(productUnits, eq(purchaseItems.unitId, productUnits.id))
    .where(eq(purchaseItems.purchaseId, id));

  const payments = await db
    .select({
      id: purchasePayments.id,
      amount: purchasePayments.amount,
      paymentMethod: purchasePayments.paymentMethod,
      reference: purchasePayments.reference,
      paymentDate: purchasePayments.paymentDate,
      notes: purchasePayments.notes,
      userName: users.fullName,
    })
    .from(purchasePayments)
    .innerJoin(users, eq(purchasePayments.userId, users.id))
    .where(eq(purchasePayments.purchaseId, id))
    .orderBy(desc(purchasePayments.paymentDate));

  return { ...purchase, items, payments };
}

export async function createPurchase(
  input: CreatePurchaseInput,
  userId: number,
  ipAddress?: string
) {
  const createdId = await db.transaction(async (tx) => {
    const lockedSup = await tx.execute(
      sql`SELECT id, name, outstanding_balance FROM suppliers WHERE id = ${input.supplierId} FOR UPDATE`
    );
    const supplierRow = lockedSup.rows[0] as
      | { id: number; name: string; outstanding_balance: string }
      | undefined;

    if (!supplierRow) throw new NotFoundError('Supplier not found');

    let subtotalCents = 0;
    const preparedItems: Array<{
      productId: number;
      unitId: number;
      quantityOrdered: string;
      baseMultiplier: string;
      unitPurchasePrice: string;
      lineTotal: string;
      batchNumber: string | null;
      manufacturingDate: string | null;
      expirationDate: string | null;
    }> = [];

    for (const item of input.items) {
      const [prod] = await tx
        .select({ id: products.id, baseUnitId: products.baseUnitId })
        .from(products)
        .where(eq(products.id, item.productId))
        .limit(1);

      if (!prod) throw new NotFoundError(`Product ID ${item.productId} not found`);

      const unitId = item.unitId ?? prod.baseUnitId;
      const multiplier = await resolveUnitMultiplier(tx, prod.id, unitId, prod.baseUnitId);
      const qtyStr = item.quantityOrdered.toFixed(3);
      const unitPriceStr = item.unitPurchasePrice.toFixed(2);
      const lineTotal = multiplyMoney(unitPriceStr, qtyStr);

      subtotalCents += toCents(lineTotal);
      preparedItems.push({
        productId: prod.id,
        unitId,
        quantityOrdered: qtyStr,
        baseMultiplier: multiplier,
        unitPurchasePrice: unitPriceStr,
        lineTotal,
        batchNumber: item.batchNumber || null,
        manufacturingDate: item.manufacturingDate || null,
        expirationDate: item.expirationDate || null,
      });
    }

    const discountCents = toCents(input.discountAmount);
    const additionalCents = toCents(input.additionalCosts);
    const totalCostCents = subtotalCents - discountCents + additionalCents;

    if (totalCostCents < 0) {
      throw new BadRequestError('Discount cannot exceed purchase subtotal plus additional costs');
    }

    const paidCents = input.status === 'draft' ? 0 : toCents(input.paidAmount);
    if (paidCents > totalCostCents) {
      throw new BadRequestError('Paid amount cannot exceed total purchase cost');
    }

    const balanceDueCents = totalCostCents - paidCents;
    const purchaseNumber = generateDocumentCode('PO');

    const [po] = await tx
      .insert(purchases)
      .values({
        purchaseNumber,
        supplierId: input.supplierId,
        userId,
        status: input.status,
        orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
        expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
        subtotal: fromCents(subtotalCents),
        discountAmount: fromCents(discountCents),
        additionalCosts: fromCents(additionalCents),
        totalCost: fromCents(totalCostCents),
        paidAmount: fromCents(paidCents),
        balanceDue: fromCents(balanceDueCents),
        notes: input.notes ?? null,
      })
      .returning();

    await tx.insert(purchaseItems).values(
      preparedItems.map((it) => ({
        purchaseId: po.id,
        ...it,
      }))
    );

    if (input.status === 'ordered') {
      if (paidCents > 0) {
        await tx.insert(purchasePayments).values({
          purchaseId: po.id,
          supplierId: input.supplierId,
          userId,
          amount: fromCents(paidCents),
          paymentMethod: input.paymentMethod,
          notes: 'Initial payment on purchase order',
        });
      }

      if (balanceDueCents > 0) {
        await tx
          .update(suppliers)
          .set({
            outstandingBalance: addMoney(
              supplierRow.outstanding_balance,
              fromCents(balanceDueCents)
            ),
            updatedAt: new Date(),
          })
          .where(eq(suppliers.id, input.supplierId));
      }
    }

    await logActivity(
      {
        userId,
        action: 'PURCHASE_CREATED',
        module: 'purchases',
        entityType: 'purchase',
        entityId: po.id,
        entityLabel: `${po.purchaseNumber} (${supplierRow.name})`,
        details: { status: po.status, totalCost: po.totalCost },
        ipAddress,
      },
      tx
    );

    return po.id;
  });

  return getPurchaseById(createdId);
}

export async function updatePurchaseStatus(
  id: number,
  status: 'ordered' | 'cancelled',
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedPo = await tx.execute(
      sql`SELECT id, purchase_number, supplier_id, status, balance_due FROM purchases WHERE id = ${id} FOR UPDATE`
    );
    const po = lockedPo.rows[0] as
      | {
          id: number;
          purchase_number: string;
          supplier_id: number;
          status: string;
          balance_due: string;
        }
      | undefined;

    if (!po) throw new NotFoundError('Purchase order not found');

    if (status === 'ordered') {
      if (po.status !== 'draft') {
        throw new BadRequestError('Only draft purchase orders can be marked as ordered');
      }
      const [sup] = await tx
        .select({ outstandingBalance: suppliers.outstandingBalance })
        .from(suppliers)
        .where(eq(suppliers.id, po.supplier_id));

      await tx
        .update(purchases)
        .set({ status: 'ordered', updatedAt: new Date() })
        .where(eq(purchases.id, id));

      if (toCents(po.balance_due) > 0 && sup) {
        await tx
          .update(suppliers)
          .set({
            outstandingBalance: addMoney(sup.outstandingBalance, po.balance_due),
            updatedAt: new Date(),
          })
          .where(eq(suppliers.id, po.supplier_id));
      }
    } else if (status === 'cancelled') {
      if (po.status !== 'draft' && po.status !== 'ordered') {
        throw new BadRequestError('Cannot cancel a purchase order that has already received goods');
      }

      if (po.status === 'ordered' && toCents(po.balance_due) > 0) {
        const [sup] = await tx
          .select({ outstandingBalance: suppliers.outstandingBalance })
          .from(suppliers)
          .where(eq(suppliers.id, po.supplier_id));
        if (sup) {
          const nextBalCents = Math.max(
            0,
            toCents(sup.outstandingBalance) - toCents(po.balance_due)
          );
          await tx
            .update(suppliers)
            .set({ outstandingBalance: fromCents(nextBalCents), updatedAt: new Date() })
            .where(eq(suppliers.id, po.supplier_id));
        }
      }

      await tx
        .update(purchases)
        .set({ status: 'cancelled', balanceDue: '0.00', updatedAt: new Date() })
        .where(eq(purchases.id, id));
    }

    await logActivity(
      {
        userId,
        action: `PURCHASE_${status.toUpperCase()}`,
        module: 'purchases',
        entityType: 'purchase',
        entityId: id,
        entityLabel: po.purchase_number,
        ipAddress,
      },
      tx
    );
  });

  return getPurchaseById(id);
}

export async function receivePurchaseItems(
  purchaseId: number,
  input: ReceivePurchaseInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedPo = await tx.execute(
      sql`SELECT id, purchase_number, supplier_id, status, order_date FROM purchases WHERE id = ${purchaseId} FOR UPDATE`
    );
    const po = lockedPo.rows[0] as
      | {
          id: number;
          purchase_number: string;
          supplier_id: number;
          status: string;
          order_date: Date;
        }
      | undefined;

    if (!po) throw new NotFoundError('Purchase order not found');
    if (po.status !== 'ordered' && po.status !== 'partially_received') {
      throw new BadRequestError(
        `Cannot receive items for a purchase order in "${po.status}" status`
      );
    }

    const poItems = await tx
      .select()
      .from(purchaseItems)
      .where(eq(purchaseItems.purchaseId, purchaseId));
    const itemMap = new Map(poItems.map((it) => [it.id, it]));

    const receivedDate = input.receivedDate ? new Date(input.receivedDate) : new Date();
    const purchaseDateStr = new Date(po.order_date).toISOString().slice(0, 10);

    for (const recv of input.items) {
      const item = itemMap.get(recv.purchaseItemId);
      if (!item) {
        throw new NotFoundError(`Purchase item ${recv.purchaseItemId} not found on this order`);
      }

      const orderedMilli = toMilliQty(item.quantityOrdered);
      const alreadyReceivedMilli = toMilliQty(item.quantityReceived);
      const receivingMilli = toMilliQty(recv.quantityReceived);

      if (alreadyReceivedMilli + receivingMilli > orderedMilli) {
        throw new BadRequestError(
          `Received quantity (${recv.quantityReceived}) exceeds remaining ordered quantity for item #${item.id}`
        );
      }

      const baseQty = multiplyQty(recv.quantityReceived, item.baseMultiplier);
      const multiplierNum = Number.parseFloat(item.baseMultiplier);
      const baseUnitCost = (
        Number.parseFloat(item.unitPurchasePrice) / (multiplierNum > 0 ? multiplierNum : 1)
      ).toFixed(2);

      const lockedProd = await tx.execute(
        sql`SELECT id, name, current_stock, track_expiration FROM products WHERE id = ${item.productId} FOR UPDATE`
      );
      const prod = lockedProd.rows[0] as
        | { id: number; name: string; current_stock: string; track_expiration: boolean }
        | undefined;
      if (!prod) throw new NotFoundError('Product not found');

      const newStock = addQty(prod.current_stock, baseQty);
      await tx
        .update(products)
        .set({
          currentStock: newStock,
          purchasePrice: baseUnitCost,
          updatedAt: new Date(),
        })
        .where(eq(products.id, prod.id));

      const batchNumber =
        recv.batchNumber?.trim() || item.batchNumber || generateDocumentCode('BATCH');
      const expDate = prod.track_expiration
        ? recv.expirationDate || item.expirationDate || null
        : null;
      const mfgDate = recv.manufacturingDate || item.manufacturingDate || null;

      const [batch] = await tx
        .insert(stockBatches)
        .values({
          batchNumber,
          productId: prod.id,
          supplierId: po.supplier_id,
          purchaseId: po.id,
          purchaseItemId: item.id,
          quantityReceived: baseQty,
          quantityRemaining: baseQty,
          unitCost: baseUnitCost,
          purchaseDate: purchaseDateStr,
          manufacturingDate: mfgDate,
          expirationDate: expDate,
          status: 'active',
        })
        .returning();

      await tx.insert(stockMovements).values({
        productId: prod.id,
        batchId: batch.id,
        movementType: 'purchase_receipt',
        quantity: baseQty,
        previousStock: prod.current_stock,
        newStock,
        referenceType: 'purchase',
        referenceId: po.id,
        referenceCode: po.purchase_number,
        userId,
        reason: `Goods received from ${po.purchase_number}`,
      });

      const updatedQtyReceived = addQty(item.quantityReceived, recv.quantityReceived);
      item.quantityReceived = updatedQtyReceived;

      await tx
        .update(purchaseItems)
        .set({
          quantityReceived: updatedQtyReceived,
          batchNumber,
          manufacturingDate: mfgDate,
          expirationDate: expDate,
        })
        .where(eq(purchaseItems.id, item.id));
    }

    const allReceived = poItems.every(
      (it) => toMilliQty(it.quantityReceived) >= toMilliQty(it.quantityOrdered)
    );

    await tx
      .update(purchases)
      .set({
        status: allReceived ? 'received' : 'partially_received',
        receivedDate,
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchaseId));

    await logActivity(
      {
        userId,
        action: allReceived ? 'PURCHASE_RECEIVED' : 'PURCHASE_PARTIALLY_RECEIVED',
        module: 'purchases',
        entityType: 'purchase',
        entityId: purchaseId,
        entityLabel: po.purchase_number,
        ipAddress,
      },
      tx
    );
  });

  return getPurchaseById(purchaseId);
}

export async function recordPurchasePayment(
  purchaseId: number,
  input: PurchasePaymentInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedPo = await tx.execute(
      sql`SELECT id, purchase_number, supplier_id, status, paid_amount, balance_due FROM purchases WHERE id = ${purchaseId} FOR UPDATE`
    );
    const po = lockedPo.rows[0] as
      | {
          id: number;
          purchase_number: string;
          supplier_id: number;
          status: string;
          paid_amount: string;
          balance_due: string;
        }
      | undefined;

    if (!po) throw new NotFoundError('Purchase order not found');
    if (po.status === 'draft' || po.status === 'cancelled') {
      throw new BadRequestError('Cannot record payment on a draft or cancelled purchase order');
    }

    const dueCents = toCents(po.balance_due);
    const payCents = toCents(input.amount);
    if (payCents > dueCents) {
      throw new BadRequestError(
        `Payment amount exceeds remaining purchase balance (${po.balance_due})`
      );
    }

    const payStr = fromCents(payCents);
    await tx.insert(purchasePayments).values({
      purchaseId,
      supplierId: po.supplier_id,
      userId,
      amount: payStr,
      paymentMethod: input.paymentMethod,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
    });

    await tx
      .update(purchases)
      .set({
        paidAmount: addMoney(po.paid_amount, payStr),
        balanceDue: subtractMoney(po.balance_due, payStr),
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchaseId));

    const lockedSup = await tx.execute(
      sql`SELECT outstanding_balance FROM suppliers WHERE id = ${po.supplier_id} FOR UPDATE`
    );
    const sup = lockedSup.rows[0] as { outstanding_balance: string } | undefined;
    if (sup) {
      const nextSupBal = Math.max(0, toCents(sup.outstanding_balance) - payCents);
      await tx
        .update(suppliers)
        .set({ outstandingBalance: fromCents(nextSupBal), updatedAt: new Date() })
        .where(eq(suppliers.id, po.supplier_id));
    }

    await logActivity(
      {
        userId,
        action: 'PURCHASE_PAYMENT_RECORDED',
        module: 'purchases',
        entityType: 'purchase',
        entityId: purchaseId,
        entityLabel: po.purchase_number,
        details: { amount: payStr, method: input.paymentMethod },
        ipAddress,
      },
      tx
    );
  });

  return getPurchaseById(purchaseId);
}

export async function returnPurchaseItems(
  purchaseId: number,
  input: ReturnPurchaseInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedPo = await tx.execute(
      sql`SELECT id, purchase_number, supplier_id, status, total_cost, paid_amount, balance_due FROM purchases WHERE id = ${purchaseId} FOR UPDATE`
    );
    const po = lockedPo.rows[0] as
      | {
          id: number;
          purchase_number: string;
          supplier_id: number;
          status: string;
          total_cost: string;
          paid_amount: string;
          balance_due: string;
        }
      | undefined;

    if (!po) throw new NotFoundError('Purchase order not found');
    if (po.status !== 'partially_received' && po.status !== 'received') {
      throw new BadRequestError('Only received goods can be returned to the supplier');
    }

    const poItems = await tx
      .select()
      .from(purchaseItems)
      .where(eq(purchaseItems.purchaseId, purchaseId));
    const itemMap = new Map(poItems.map((it) => [it.id, it]));

    let totalReturnCents = 0;

    for (const ret of input.items) {
      const item = itemMap.get(ret.purchaseItemId);
      if (!item) throw new NotFoundError(`Purchase item #${ret.purchaseItemId} not found`);

      const returnableMilli =
        toMilliQty(item.quantityReceived) - toMilliQty(item.quantityReturned);
      const retMilli = toMilliQty(ret.quantityReturned);

      if (retMilli > returnableMilli) {
        throw new BadRequestError(
          `Cannot return more than received available quantity for item #${item.id}`
        );
      }

      const baseQty = multiplyQty(ret.quantityReturned, item.baseMultiplier);
      const baseQtyMilli = toMilliQty(baseQty);

      const lockedProd = await tx.execute(
        sql`SELECT id, name, current_stock FROM products WHERE id = ${item.productId} FOR UPDATE`
      );
      const prod = lockedProd.rows[0] as
        | { id: number; name: string; current_stock: string }
        | undefined;
      if (!prod) throw new NotFoundError('Product not found');

      if (toMilliQty(prod.current_stock) < baseQtyMilli) {
        throw new BadRequestError(
          `Insufficient stock on hand to return ${prod.name} to supplier`
        );
      }

      // Deduct from corresponding purchase batch(es)
      let remainingMilli = baseQtyMilli;
      const batches = await tx
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.purchaseItemId, item.id),
            sql`${stockBatches.quantityRemaining} > 0`
          )
        );

      for (const b of batches) {
        if (remainingMilli <= 0) break;
        const availMilli = toMilliQty(b.quantityRemaining);
        const takeMilli = Math.min(availMilli, remainingMilli);
        const nextMilli = availMilli - takeMilli;
        await tx
          .update(stockBatches)
          .set({
            quantityRemaining: (nextMilli / 1000).toFixed(3),
            status: nextMilli === 0 ? 'depleted' : b.status,
            updatedAt: new Date(),
          })
          .where(eq(stockBatches.id, b.id));
        remainingMilli -= takeMilli;
      }

      const newStock = subtractQty(prod.current_stock, baseQty);
      await tx
        .update(products)
        .set({ currentStock: newStock, updatedAt: new Date() })
        .where(eq(products.id, prod.id));

      await tx.insert(stockMovements).values({
        productId: prod.id,
        batchId: batches[0]?.id ?? null,
        movementType: 'purchase_return',
        quantity: baseQty,
        previousStock: prod.current_stock,
        newStock,
        referenceType: 'purchase',
        referenceId: po.id,
        referenceCode: po.purchase_number,
        userId,
        reason: input.reason,
      });

      await tx
        .update(purchaseItems)
        .set({ quantityReturned: addQty(item.quantityReturned, ret.quantityReturned) })
        .where(eq(purchaseItems.id, item.id));

      totalReturnCents += toCents(multiplyMoney(item.unitPurchasePrice, ret.quantityReturned));
    }

    const nextTotalCents = Math.max(0, toCents(po.total_cost) - totalReturnCents);
    const oldBalanceCents = toCents(po.balance_due);
    const nextBalanceCents = Math.max(0, nextTotalCents - toCents(po.paid_amount));
    const balanceReductionCents = Math.max(0, oldBalanceCents - nextBalanceCents);

    await tx
      .update(purchases)
      .set({
        totalCost: fromCents(nextTotalCents),
        balanceDue: fromCents(nextBalanceCents),
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, purchaseId));

    if (balanceReductionCents > 0) {
      const lockedSup = await tx.execute(
        sql`SELECT outstanding_balance FROM suppliers WHERE id = ${po.supplier_id} FOR UPDATE`
      );
      const sup = lockedSup.rows[0] as { outstanding_balance: string } | undefined;
      if (sup) {
        const nextSupBal = Math.max(0, toCents(sup.outstanding_balance) - balanceReductionCents);
        await tx
          .update(suppliers)
          .set({ outstandingBalance: fromCents(nextSupBal), updatedAt: new Date() })
          .where(eq(suppliers.id, po.supplier_id));
      }
    }

    await logActivity(
      {
        userId,
        action: 'PURCHASE_RETURN_PROCESSED',
        module: 'purchases',
        entityType: 'purchase',
        entityId: purchaseId,
        entityLabel: po.purchase_number,
        details: { returnAmount: fromCents(totalReturnCents), reason: input.reason },
        ipAddress,
      },
      tx
    );
  });

  return getPurchaseById(purchaseId);
}
