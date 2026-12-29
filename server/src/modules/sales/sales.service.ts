import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  businessSettings,
  customers,
  products,
  productUnits,
  saleItems,
  salePayments,
  sales,
  stockBatches,
  stockMovements,
  users,
} from '../../db/schema/index';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import {
  addMoney,
  addQty,
  fromCents,
  fromMilliQty,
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
import { PERMISSIONS } from '../../config/constants';
import type { z } from 'zod';
import type {
  createSaleSchema,
  returnSaleSchema,
  salePaymentSchema,
  saleQuerySchema,
} from './sales.schema';

type CreateSaleInput = z.infer<typeof createSaleSchema>;
type SalePaymentInput = z.infer<typeof salePaymentSchema>;
type ReturnSaleInput = z.infer<typeof returnSaleSchema>;
type CancelSaleInput = { reason: string };
type SaleQuery = z.infer<typeof saleQuerySchema>;

export async function listSales(query: SaleQuery) {
  const conditions = [];
  if (query.customerId) conditions.push(eq(sales.customerId, query.customerId));
  if (query.userId) conditions.push(eq(sales.userId, query.userId));
  if (query.status !== 'all') conditions.push(eq(sales.status, query.status));
  if (query.paymentMethod && query.paymentMethod !== 'all') {
    conditions.push(eq(sales.paymentMethod, query.paymentMethod));
  }
  if (query.startDate) conditions.push(gte(sales.saleDate, new Date(query.startDate)));
  if (query.endDate) {
    const end = new Date(query.endDate);
    end.setHours(23, 59, 59, 999);
    conditions.push(lte(sales.saleDate, end));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(ilike(sales.invoiceNumber, pattern), ilike(customers.fullName, pattern))!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const items = await db
    .select({
      id: sales.id,
      invoiceNumber: sales.invoiceNumber,
      customerId: sales.customerId,
      customerName: customers.fullName,
      customerType: customers.customerType,
      userId: sales.userId,
      cashierName: users.fullName,
      status: sales.status,
      saleDate: sales.saleDate,
      subtotal: sales.subtotal,
      discountAmount: sales.discountAmount,
      taxAmount: sales.taxAmount,
      totalAmount: sales.totalAmount,
      paidAmount: sales.paidAmount,
      balanceDue: sales.balanceDue,
      totalCost: sales.totalCost,
      grossProfit: sales.grossProfit,
      paymentMethod: sales.paymentMethod,
      createdAt: sales.createdAt,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .innerJoin(users, eq(sales.userId, users.id))
    .where(whereClause)
    .orderBy(desc(sales.saleDate), desc(sales.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getSaleById(id: number) {
  const [sale] = await db
    .select({
      id: sales.id,
      invoiceNumber: sales.invoiceNumber,
      customerId: sales.customerId,
      customerName: customers.fullName,
      customerPhone: customers.phone,
      customerType: customers.customerType,
      userId: sales.userId,
      cashierName: users.fullName,
      status: sales.status,
      saleDate: sales.saleDate,
      subtotal: sales.subtotal,
      discountAmount: sales.discountAmount,
      taxAmount: sales.taxAmount,
      totalAmount: sales.totalAmount,
      paidAmount: sales.paidAmount,
      balanceDue: sales.balanceDue,
      totalCost: sales.totalCost,
      grossProfit: sales.grossProfit,
      paymentMethod: sales.paymentMethod,
      notes: sales.notes,
      createdAt: sales.createdAt,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .innerJoin(users, eq(sales.userId, users.id))
    .where(eq(sales.id, id))
    .limit(1);

  if (!sale) throw new NotFoundError('Sale invoice not found');

  const items = await db
    .select({
      id: saleItems.id,
      productId: saleItems.productId,
      productName: products.name,
      productSku: products.sku,
      unitId: saleItems.unitId,
      unitName: productUnits.name,
      unitAbbr: productUnits.abbreviation,
      batchId: saleItems.batchId,
      batchNumber: stockBatches.batchNumber,
      quantity: saleItems.quantity,
      baseQuantity: saleItems.baseQuantity,
      quantityReturned: saleItems.quantityReturned,
      unitPrice: saleItems.unitPrice,
      unitCost: saleItems.unitCost,
      discountAmount: saleItems.discountAmount,
      lineTotal: saleItems.lineTotal,
      lineProfit: saleItems.lineProfit,
    })
    .from(saleItems)
    .innerJoin(products, eq(saleItems.productId, products.id))
    .innerJoin(productUnits, eq(saleItems.unitId, productUnits.id))
    .leftJoin(stockBatches, eq(saleItems.batchId, stockBatches.id))
    .where(eq(saleItems.saleId, id));

  const payments = await db
    .select({
      id: salePayments.id,
      amount: salePayments.amount,
      paymentMethod: salePayments.paymentMethod,
      reference: salePayments.reference,
      paymentDate: salePayments.paymentDate,
      notes: salePayments.notes,
      userName: users.fullName,
    })
    .from(salePayments)
    .innerJoin(users, eq(salePayments.userId, users.id))
    .where(eq(salePayments.saleId, id))
    .orderBy(desc(salePayments.paymentDate));

  return { ...sale, items, payments };
}

export async function createSale(
  input: CreateSaleInput,
  user: { id: number; canOverrideNegativeStock: boolean; permissions: string[] },
  ipAddress?: string
) {
  const hasDiscount =
    input.discountAmount > 0 || input.items.some((item) => (item.discountAmount ?? 0) > 0);
  if (hasDiscount && !user.permissions.includes(PERMISSIONS.SALES_DISCOUNT)) {
    throw new ForbiddenError('You do not have permission to apply sales discounts');
  }

  const createdSaleId = await db.transaction(async (tx) => {
    const [settings] = await tx.select().from(businessSettings).limit(1);
    const todayStr = new Date().toISOString().slice(0, 10);

    // Resolve customer (defaults to Walk-in Customer)
    let customerRow:
      | { id: number; full_name: string; customer_type: string; outstanding_balance: string }
      | undefined;

    if (input.customerId) {
      const res = await tx.execute(
        sql`SELECT id, full_name, customer_type, outstanding_balance FROM customers WHERE id = ${input.customerId} FOR UPDATE`
      );
      customerRow = res.rows[0] as typeof customerRow;
      if (!customerRow) throw new NotFoundError('Customer not found');
    } else {
      const res = await tx.execute(
        sql`SELECT id, full_name, customer_type, outstanding_balance FROM customers WHERE customer_type = 'walk_in' ORDER BY id ASC LIMIT 1 FOR UPDATE`
      );
      customerRow = res.rows[0] as typeof customerRow;
    }

    const canOverrideNegative =
      Boolean(settings?.allowNegativeStock) &&
      input.overrideNegativeStock &&
      (user.canOverrideNegativeStock ||
        user.permissions.includes(PERMISSIONS.INVENTORY_OVERRIDE_NEGATIVE));

    let subtotalCents = 0;
    let totalCostCents = 0;

    const invoiceNumber = generateDocumentCode('INV');

    // Lock all distinct products deterministically by ID to avoid deadlocks
    const distinctProductIds = Array.from(new Set(input.items.map((i) => i.productId))).sort(
      (a, b) => a - b
    );
    const productLockMap = new Map<
      number,
      {
        id: number;
        name: string;
        base_unit_id: number;
        purchase_price: string;
        selling_price: string;
        current_stock: string;
      }
    >();

    for (const pid of distinctProductIds) {
      const res = await tx.execute(
        sql`SELECT id, name, base_unit_id, purchase_price, selling_price, current_stock FROM products WHERE id = ${pid} FOR UPDATE`
      );
      const row = res.rows[0] as
        | {
            id: number;
            name: string;
            base_unit_id: number;
            purchase_price: string;
            selling_price: string;
            current_stock: string;
          }
        | undefined;
      if (!row) throw new NotFoundError(`Product ID ${pid} not found`);
      productLockMap.set(pid, row);
    }

    const preparedSaleItems: Array<{
      productId: number;
      unitId: number;
      batchId: number | null;
      quantity: string;
      baseQuantity: string;
      unitPrice: string;
      unitCost: string;
      discountAmount: string;
      lineTotal: string;
      lineProfit: string;
      movements: Array<{
        productId: number;
        batchId: number | null;
        quantity: string;
        previousStock: string;
        newStock: string;
      }>;
    }> = [];

    for (const item of input.items) {
      const prod = productLockMap.get(item.productId)!;
      const unitId = item.unitId ?? prod.base_unit_id;
      const multiplier = await resolveUnitMultiplier(tx, prod.id, unitId, prod.base_unit_id);
      const baseQtyStr = multiplyQty(item.quantity, multiplier);
      const baseQtyMilli = toMilliQty(baseQtyStr);
      const availableMilli = toMilliQty(prod.current_stock);

      if (availableMilli < baseQtyMilli && !canOverrideNegative) {
        throw new BadRequestError(
          `Insufficient stock for "${prod.name}". Available: ${prod.current_stock}, requested: ${baseQtyStr}`
        );
      }

      // FEFO Batch Allocation (never auto-select expired batches)
      const activeBatches = await tx
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.productId, prod.id),
            eq(stockBatches.status, 'active'),
            sql`${stockBatches.quantityRemaining} > 0`,
            sql`(${stockBatches.expirationDate} IS NULL OR ${stockBatches.expirationDate} >= ${todayStr})`
          )
        )
        .orderBy(
          sql`${stockBatches.expirationDate} ASC NULLS LAST`,
          asc(stockBatches.purchaseDate),
          asc(stockBatches.id)
        );

      let remainingToAllocateMilli = baseQtyMilli;
      let weightedCostCents = 0;
      let primaryBatchId: number | null = null;
      const itemMovements: Array<{
        productId: number;
        batchId: number | null;
        quantity: string;
        previousStock: string;
        newStock: string;
      }> = [];

      let runningStock = prod.current_stock;

      for (const batch of activeBatches) {
        if (remainingToAllocateMilli <= 0) break;
        const batchAvailMilli = toMilliQty(batch.quantityRemaining);
        const takeMilli = Math.min(batchAvailMilli, remainingToAllocateMilli);
        const takeQtyStr = fromMilliQty(takeMilli);
        const nextBatchMilli = batchAvailMilli - takeMilli;

        if (!primaryBatchId) primaryBatchId = batch.id;

        weightedCostCents += toCents(multiplyMoney(batch.unitCost, takeQtyStr));

        await tx
          .update(stockBatches)
          .set({
            quantityRemaining: fromMilliQty(nextBatchMilli),
            status: nextBatchMilli === 0 ? 'depleted' : 'active',
            updatedAt: new Date(),
          })
          .where(eq(stockBatches.id, batch.id));

        const nextRunningStock = subtractQty(runningStock, takeQtyStr);
        itemMovements.push({
          productId: prod.id,
          batchId: batch.id,
          quantity: takeQtyStr,
          previousStock: runningStock,
          newStock: nextRunningStock,
        });
        runningStock = nextRunningStock;
        remainingToAllocateMilli -= takeMilli;
      }

      // If there is remaining unbatched stock (e.g., legacy/negative override), allocate at product purchase_price
      if (remainingToAllocateMilli > 0) {
        // Ensure non-expired stock covers request if no override
        const unbatchedQtyStr = fromMilliQty(remainingToAllocateMilli);
        weightedCostCents += toCents(multiplyMoney(prod.purchase_price, unbatchedQtyStr));
        const nextRunningStock = subtractQty(runningStock, unbatchedQtyStr);
        itemMovements.push({
          productId: prod.id,
          batchId: null,
          quantity: unbatchedQtyStr,
          previousStock: runningStock,
          newStock: nextRunningStock,
        });
        runningStock = nextRunningStock;
      }

      prod.current_stock = runningStock;
      await tx
        .update(products)
        .set({ currentStock: runningStock, updatedAt: new Date() })
        .where(eq(products.id, prod.id));

      const defaultUnitPrice =
        Number.parseFloat(prod.selling_price) * Number.parseFloat(multiplier);
      const unitPriceStr = (item.unitPrice ?? defaultUnitPrice).toFixed(2);
      const qtyStr = item.quantity.toFixed(3);
      const grossLineCents = toCents(multiplyMoney(unitPriceStr, qtyStr));
      const lineDiscountCents = toCents(item.discountAmount ?? 0);
      const lineTotalCents = Math.max(0, grossLineCents - lineDiscountCents);
      const lineProfitCents = lineTotalCents - weightedCostCents;
      const effectiveBaseUnitCost =
        baseQtyMilli > 0
          ? fromCents(Math.round((weightedCostCents * 1000) / baseQtyMilli))
          : prod.purchase_price;

      subtotalCents += lineTotalCents;
      totalCostCents += weightedCostCents;

      preparedSaleItems.push({
        productId: prod.id,
        unitId,
        batchId: primaryBatchId,
        quantity: qtyStr,
        baseQuantity: baseQtyStr,
        unitPrice: unitPriceStr,
        unitCost: effectiveBaseUnitCost,
        discountAmount: fromCents(lineDiscountCents),
        lineTotal: fromCents(lineTotalCents),
        lineProfit: fromCents(lineProfitCents),
        movements: itemMovements,
      });
    }

    const orderDiscountCents = toCents(input.discountAmount);
    if (orderDiscountCents > subtotalCents) {
      throw new BadRequestError('Order discount cannot exceed sale subtotal');
    }

    const netRevenueCents = subtotalCents - orderDiscountCents;
    const taxRateNum = settings?.taxEnabled ? Number.parseFloat(settings.taxRate) : 0;
    const taxCents = Math.round((netRevenueCents * taxRateNum) / 100);
    const totalAmountCents = netRevenueCents + taxCents;
    const grossProfitCents = netRevenueCents - totalCostCents;

    const paidCents =
      input.paidAmount !== undefined ? toCents(input.paidAmount) : totalAmountCents;

    if (paidCents > totalAmountCents) {
      throw new BadRequestError('Paid amount cannot exceed total sale amount');
    }

    const balanceDueCents = totalAmountCents - paidCents;
    if (balanceDueCents > 0 && (!customerRow || customerRow.customer_type === 'walk_in')) {
      throw new BadRequestError(
        'Walk-in customers must pay in full. Select a regular customer for partial payment.'
      );
    }

    const saleStatus = balanceDueCents === 0 ? 'completed' : 'partially_paid';

    const [createdSale] = await tx
      .insert(sales)
      .values({
        invoiceNumber,
        customerId: customerRow?.id ?? null,
        userId: user.id,
        status: saleStatus,
        subtotal: fromCents(subtotalCents),
        discountAmount: fromCents(orderDiscountCents),
        taxAmount: fromCents(taxCents),
        totalAmount: fromCents(totalAmountCents),
        paidAmount: fromCents(paidCents),
        balanceDue: fromCents(balanceDueCents),
        totalCost: fromCents(totalCostCents),
        grossProfit: fromCents(grossProfitCents),
        paymentMethod: input.paymentMethod,
        notes: input.notes ?? null,
      })
      .returning();

    for (const line of preparedSaleItems) {
      await tx.insert(saleItems).values({
        saleId: createdSale.id,
        productId: line.productId,
        unitId: line.unitId,
        batchId: line.batchId,
        quantity: line.quantity,
        baseQuantity: line.baseQuantity,
        unitPrice: line.unitPrice,
        unitCost: line.unitCost,
        discountAmount: line.discountAmount,
        lineTotal: line.lineTotal,
        lineProfit: line.lineProfit,
      });

      for (const mv of line.movements) {
        await tx.insert(stockMovements).values({
          productId: mv.productId,
          batchId: mv.batchId,
          movementType: 'sale',
          quantity: mv.quantity,
          previousStock: mv.previousStock,
          newStock: mv.newStock,
          referenceType: 'sale',
          referenceId: createdSale.id,
          referenceCode: invoiceNumber,
          userId: user.id,
          reason: `Sold via ${invoiceNumber}`,
        });
      }
    }

    if (paidCents > 0) {
      await tx.insert(salePayments).values({
        saleId: createdSale.id,
        customerId: customerRow?.id ?? null,
        userId: user.id,
        amount: fromCents(paidCents),
        paymentMethod: input.paymentMethod,
        notes: 'Initial sale payment',
      });
    }

    if (balanceDueCents > 0 && customerRow) {
      await tx
        .update(customers)
        .set({
          outstandingBalance: addMoney(
            customerRow.outstanding_balance,
            fromCents(balanceDueCents)
          ),
          updatedAt: new Date(),
        })
        .where(eq(customers.id, customerRow.id));
    }

    await logActivity(
      {
        userId: user.id,
        action: 'SALE_CREATED',
        module: 'sales',
        entityType: 'sale',
        entityId: createdSale.id,
        entityLabel: invoiceNumber,
        details: {
          totalAmount: createdSale.totalAmount,
          grossProfit: createdSale.grossProfit,
          status: createdSale.status,
        },
        ipAddress,
      },
      tx
    );

    return createdSale.id;
  });

  return getSaleById(createdSaleId);
}

export async function recordSalePayment(
  saleId: number,
  input: SalePaymentInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedSale = await tx.execute(
      sql`SELECT id, invoice_number, customer_id, status, paid_amount, balance_due FROM sales WHERE id = ${saleId} FOR UPDATE`
    );
    const saleRow = lockedSale.rows[0] as
      | {
          id: number;
          invoice_number: string;
          customer_id: number | null;
          status: string;
          paid_amount: string;
          balance_due: string;
        }
      | undefined;

    if (!saleRow) throw new NotFoundError('Sale not found');
    if (saleRow.status === 'cancelled' || saleRow.status === 'refunded') {
      throw new BadRequestError('Cannot record payment on a cancelled or refunded sale');
    }

    const dueCents = toCents(saleRow.balance_due);
    const payCents = toCents(input.amount);
    if (payCents > dueCents) {
      throw new BadRequestError(
        `Payment exceeds remaining balance due (${saleRow.balance_due})`
      );
    }

    const payStr = fromCents(payCents);
    await tx.insert(salePayments).values({
      saleId,
      customerId: saleRow.customer_id,
      userId,
      amount: payStr,
      paymentMethod: input.paymentMethod,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
    });

    const nextDue = subtractMoney(saleRow.balance_due, payStr);
    await tx
      .update(sales)
      .set({
        paidAmount: addMoney(saleRow.paid_amount, payStr),
        balanceDue: nextDue,
        status: toCents(nextDue) === 0 ? 'completed' : 'partially_paid',
        updatedAt: new Date(),
      })
      .where(eq(sales.id, saleId));

    if (saleRow.customer_id) {
      const custRes = await tx.execute(
        sql`SELECT outstanding_balance FROM customers WHERE id = ${saleRow.customer_id} FOR UPDATE`
      );
      const cust = custRes.rows[0] as { outstanding_balance: string } | undefined;
      if (cust) {
        const nextBalCents = Math.max(0, toCents(cust.outstanding_balance) - payCents);
        await tx
          .update(customers)
          .set({ outstandingBalance: fromCents(nextBalCents), updatedAt: new Date() })
          .where(eq(customers.id, saleRow.customer_id));
      }
    }

    await logActivity(
      {
        userId,
        action: 'SALE_PAYMENT_RECORDED',
        module: 'sales',
        entityType: 'sale',
        entityId: saleId,
        entityLabel: saleRow.invoice_number,
        details: { amount: payStr, method: input.paymentMethod },
        ipAddress,
      },
      tx
    );
  });

  return getSaleById(saleId);
}

export async function processSaleReturn(
  saleId: number,
  input: ReturnSaleInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedSale = await tx.execute(
      sql`SELECT id, invoice_number, customer_id, status, subtotal, discount_amount, tax_amount, total_amount, paid_amount, balance_due, total_cost, gross_profit FROM sales WHERE id = ${saleId} FOR UPDATE`
    );
    const saleRow = lockedSale.rows[0] as
      | {
          id: number;
          invoice_number: string;
          customer_id: number | null;
          status: string;
          subtotal: string;
          discount_amount: string;
          tax_amount: string;
          total_amount: string;
          paid_amount: string;
          balance_due: string;
          total_cost: string;
          gross_profit: string;
        }
      | undefined;

    if (!saleRow) throw new NotFoundError('Sale not found');
    if (saleRow.status === 'cancelled' || saleRow.status === 'refunded') {
      throw new BadRequestError(`Sale is already ${saleRow.status}`);
    }

    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    const itemMap = new Map(items.map((it) => [it.id, it]));

    let returnSubtotalCents = 0;
    let returnCostCents = 0;

    for (const ret of input.items) {
      const item = itemMap.get(ret.saleItemId);
      if (!item) throw new NotFoundError(`Sale item #${ret.saleItemId} not found`);

      const returnableMilli = toMilliQty(item.quantity) - toMilliQty(item.quantityReturned);
      const retMilli = toMilliQty(ret.quantityReturned);
      if (retMilli > returnableMilli) {
        throw new BadRequestError(`Return quantity exceeds remaining sold quantity for item #${item.id}`);
      }

      const ratio = retMilli / toMilliQty(item.quantity);
      const baseReturnQty = fromMilliQty(Math.round(toMilliQty(item.baseQuantity) * ratio));

      const lockedProd = await tx.execute(
        sql`SELECT id, current_stock FROM products WHERE id = ${item.productId} FOR UPDATE`
      );
      const prod = lockedProd.rows[0] as { id: number; current_stock: string };
      const newStock = addQty(prod.current_stock, baseReturnQty);

      await tx
        .update(products)
        .set({ currentStock: newStock, updatedAt: new Date() })
        .where(eq(products.id, prod.id));

      if (item.batchId) {
        const [batch] = await tx
          .select()
          .from(stockBatches)
          .where(eq(stockBatches.id, item.batchId))
          .limit(1);
        if (batch) {
          await tx
            .update(stockBatches)
            .set({
              quantityRemaining: addQty(batch.quantityRemaining, baseReturnQty),
              status: batch.status === 'depleted' ? 'active' : batch.status,
              updatedAt: new Date(),
            })
            .where(eq(stockBatches.id, batch.id));
        }
      }

      await tx.insert(stockMovements).values({
        productId: prod.id,
        batchId: item.batchId,
        movementType: 'sale_return',
        quantity: baseReturnQty,
        previousStock: prod.current_stock,
        newStock,
        referenceType: 'sale',
        referenceId: saleId,
        referenceCode: saleRow.invoice_number,
        userId,
        reason: input.reason,
      });

      item.quantityReturned = addQty(item.quantityReturned, ret.quantityReturned);
      await tx
        .update(saleItems)
        .set({ quantityReturned: item.quantityReturned })
        .where(eq(saleItems.id, item.id));

      returnSubtotalCents += Math.round(toCents(item.lineTotal) * ratio);
      returnCostCents += toCents(multiplyMoney(item.unitCost, baseReturnQty));
    }

    const fullyReturned = items.every(
      (it) => toMilliQty(it.quantityReturned) >= toMilliQty(it.quantity)
    );

    const subtotalCents = toCents(saleRow.subtotal);
    const discountCents = toCents(saleRow.discount_amount);
    const taxCents = toCents(saleRow.tax_amount);

    const discountShareCents =
      subtotalCents > 0 ? Math.round((discountCents * returnSubtotalCents) / subtotalCents) : 0;
    const netReturnCents = Math.max(0, returnSubtotalCents - discountShareCents);
    const taxShareCents =
      subtotalCents > 0 ? Math.round((taxCents * returnSubtotalCents) / subtotalCents) : 0;
    const totalReturnBilledCents = netReturnCents + taxShareCents;

    const nextSubtotalCents = fullyReturned ? 0 : Math.max(0, subtotalCents - returnSubtotalCents);
    const nextDiscountCents = fullyReturned ? 0 : Math.max(0, discountCents - discountShareCents);
    const nextTaxCents = fullyReturned ? 0 : Math.max(0, taxCents - taxShareCents);
    const nextTotalCents = fullyReturned
      ? 0
      : Math.max(0, toCents(saleRow.total_amount) - totalReturnBilledCents);
    const nextCostCents = fullyReturned
      ? 0
      : Math.max(0, toCents(saleRow.total_cost) - returnCostCents);
    const nextProfitCents = fullyReturned
      ? 0
      : toCents(saleRow.gross_profit) - (netReturnCents - returnCostCents);

    const oldBalanceCents = toCents(saleRow.balance_due);
    const nextBalanceCents = fullyReturned
      ? 0
      : Math.max(0, nextTotalCents - toCents(saleRow.paid_amount));
    const balanceReductionCents = Math.max(0, oldBalanceCents - nextBalanceCents);

    await tx
      .update(sales)
      .set({
        subtotal: fromCents(nextSubtotalCents),
        discountAmount: fromCents(nextDiscountCents),
        taxAmount: fromCents(nextTaxCents),
        totalAmount: fromCents(nextTotalCents),
        totalCost: fromCents(nextCostCents),
        grossProfit: fromCents(nextProfitCents),
        balanceDue: fromCents(nextBalanceCents),
        status: fullyReturned
          ? 'refunded'
          : nextBalanceCents === 0
            ? 'completed'
            : 'partially_paid',
        updatedAt: new Date(),
      })
      .where(eq(sales.id, saleId));

    if (balanceReductionCents > 0 && saleRow.customer_id) {
      const custRes = await tx.execute(
        sql`SELECT outstanding_balance FROM customers WHERE id = ${saleRow.customer_id} FOR UPDATE`
      );
      const cust = custRes.rows[0] as { outstanding_balance: string } | undefined;
      if (cust) {
        const nextBalCents = Math.max(0, toCents(cust.outstanding_balance) - balanceReductionCents);
        await tx
          .update(customers)
          .set({ outstandingBalance: fromCents(nextBalCents), updatedAt: new Date() })
          .where(eq(customers.id, saleRow.customer_id));
      }
    }

    await logActivity(
      {
        userId,
        action: 'SALE_RETURN_PROCESSED',
        module: 'sales',
        entityType: 'sale',
        entityId: saleId,
        entityLabel: saleRow.invoice_number,
        details: { refundAmount: fromCents(totalReturnBilledCents), reason: input.reason },
        ipAddress,
      },
      tx
    );
  });

  return getSaleById(saleId);
}

export async function cancelSale(
  saleId: number,
  input: CancelSaleInput,
  userId: number,
  ipAddress?: string
) {
  await db.transaction(async (tx) => {
    const lockedSale = await tx.execute(
      sql`SELECT id, invoice_number, customer_id, status, balance_due FROM sales WHERE id = ${saleId} FOR UPDATE`
    );
    const saleRow = lockedSale.rows[0] as
      | {
          id: number;
          invoice_number: string;
          customer_id: number | null;
          status: string;
          balance_due: string;
        }
      | undefined;

    if (!saleRow) throw new NotFoundError('Sale not found');
    if (saleRow.status === 'cancelled' || saleRow.status === 'refunded') {
      throw new BadRequestError(`Sale is already ${saleRow.status}`);
    }

    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    if (items.some((it) => toMilliQty(it.quantityReturned) > 0)) {
      throw new BadRequestError(
        'Cannot cancel a sale that already has partial returns. Process a return for remaining items instead.'
      );
    }

    for (const item of items) {
      const lockedProd = await tx.execute(
        sql`SELECT id, current_stock FROM products WHERE id = ${item.productId} FOR UPDATE`
      );
      const prod = lockedProd.rows[0] as { id: number; current_stock: string };
      const newStock = addQty(prod.current_stock, item.baseQuantity);

      await tx
        .update(products)
        .set({ currentStock: newStock, updatedAt: new Date() })
        .where(eq(products.id, prod.id));

      if (item.batchId) {
        const [batch] = await tx
          .select()
          .from(stockBatches)
          .where(eq(stockBatches.id, item.batchId))
          .limit(1);
        if (batch) {
          await tx
            .update(stockBatches)
            .set({
              quantityRemaining: addQty(batch.quantityRemaining, item.baseQuantity),
              status: batch.status === 'depleted' ? 'active' : batch.status,
              updatedAt: new Date(),
            })
            .where(eq(stockBatches.id, batch.id));
        }
      }

      await tx.insert(stockMovements).values({
        productId: prod.id,
        batchId: item.batchId,
        movementType: 'adjustment_in',
        quantity: item.baseQuantity,
        previousStock: prod.current_stock,
        newStock,
        referenceType: 'sale',
        referenceId: saleId,
        referenceCode: saleRow.invoice_number,
        userId,
        reason: `Cancelled sale ${saleRow.invoice_number}: ${input.reason}`,
      });
    }

    const balanceDueCents = toCents(saleRow.balance_due);
    if (balanceDueCents > 0 && saleRow.customer_id) {
      const custRes = await tx.execute(
        sql`SELECT outstanding_balance FROM customers WHERE id = ${saleRow.customer_id} FOR UPDATE`
      );
      const cust = custRes.rows[0] as { outstanding_balance: string } | undefined;
      if (cust) {
        const nextBalCents = Math.max(0, toCents(cust.outstanding_balance) - balanceDueCents);
        await tx
          .update(customers)
          .set({ outstandingBalance: fromCents(nextBalCents), updatedAt: new Date() })
          .where(eq(customers.id, saleRow.customer_id));
      }
    }

    await tx
      .update(sales)
      .set({
        status: 'cancelled',
        balanceDue: '0.00',
        updatedAt: new Date(),
      })
      .where(eq(sales.id, saleId));

    await logActivity(
      {
        userId,
        action: 'SALE_CANCELLED',
        module: 'sales',
        entityType: 'sale',
        entityId: saleId,
        entityLabel: saleRow.invoice_number,
        details: { reason: input.reason },
        ipAddress,
      },
      tx
    );
  });

  return getSaleById(saleId);
}
