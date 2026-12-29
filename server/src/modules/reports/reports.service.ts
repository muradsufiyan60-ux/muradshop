import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  categories,
  customers,
  expenseCategories,
  expenses,
  products,
  productUnits,
  purchases,
  saleItems,
  sales,
  stockBatches,
  stockMovements,
  suppliers,
  users,
} from '../../db/schema/index';
import { fromCents, toCents } from '../../utils/money';

export interface ReportsFilter {
  startDate?: string;
  endDate?: string;
  categoryId?: number;
  productId?: number;
  granularity: 'daily' | 'weekly' | 'monthly' | 'yearly';
}

function resolveDateRange(startDate?: string, endDate?: string) {
  const end = endDate ? new Date(`${endDate}T23:59:59.999Z`) : new Date();
  const start = startDate
    ? new Date(`${startDate}T00:00:00.000Z`)
    : new Date(new Date().setUTCDate(end.getUTCDate() - 29));
  return {
    start,
    end,
    startStr: start.toISOString().slice(0, 10),
    endStr: end.toISOString().slice(0, 10),
  };
}

async function resolveCategoryIds(categoryId?: number): Promise<number[] | undefined> {
  if (!categoryId) return undefined;
  const children = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.parentId, categoryId));
  return [categoryId, ...children.map((c) => c.id)];
}

export async function getSalesReport(filter: ReportsFilter) {
  const { start, end } = resolveDateRange(filter.startDate, filter.endDate);
  const categoryIds = await resolveCategoryIds(filter.categoryId);

  const trunc =
    filter.granularity === 'weekly'
      ? 'week'
      : filter.granularity === 'monthly'
        ? 'month'
        : filter.granularity === 'yearly'
          ? 'year'
          : 'day';

  const hasItemFilter = Boolean(filter.productId || categoryIds);

  const periodSeries = hasItemFilter
    ? await db.execute(sql`
        SELECT
          TO_CHAR(DATE_TRUNC(${sql.raw(`'${trunc}'`)}, s.sale_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS period,
          COUNT(DISTINCT s.id)::int AS transactions,
          COALESCE(ROUND(SUM(si.line_total)::numeric, 2), 0)::text AS revenue,
          COALESCE(ROUND(SUM(si.line_total - si.line_profit)::numeric, 2), 0)::text AS cogs,
          COALESCE(ROUND(SUM(si.line_profit)::numeric, 2), 0)::text AS gross_profit
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        INNER JOIN products p ON si.product_id = p.id
        WHERE s.status NOT IN ('cancelled', 'refunded')
          AND s.sale_date >= ${start}
          AND s.sale_date <= ${end}
          ${filter.productId ? sql`AND si.product_id = ${filter.productId}` : sql``}
          ${categoryIds ? sql`AND p.category_id IN (${sql.join(categoryIds.map((id) => sql`${id}`), sql`, `)})` : sql``}
        GROUP BY 1
        ORDER BY 1 ASC
      `)
    : await db.execute(sql`
        SELECT
          TO_CHAR(DATE_TRUNC(${sql.raw(`'${trunc}'`)}, s.sale_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS period,
          COUNT(DISTINCT s.id)::int AS transactions,
          COALESCE(ROUND(SUM(s.subtotal - s.discount_amount)::numeric, 2), 0)::text AS revenue,
          COALESCE(ROUND(SUM(s.total_cost)::numeric, 2), 0)::text AS cogs,
          COALESCE(ROUND(SUM(s.gross_profit)::numeric, 2), 0)::text AS gross_profit
        FROM sales s
        WHERE s.status NOT IN ('cancelled', 'refunded')
          AND s.sale_date >= ${start}
          AND s.sale_date <= ${end}
        GROUP BY 1
        ORDER BY 1 ASC
      `);

  const itemConditions = [
    sql`${sales.status} NOT IN ('cancelled', 'refunded')`,
    sql`${sales.saleDate} >= ${start}`,
    sql`${sales.saleDate} <= ${end}`,
  ];
  if (filter.productId) itemConditions.push(eq(saleItems.productId, filter.productId));
  if (categoryIds) itemConditions.push(inArray(products.categoryId, categoryIds));

  const byProduct = await db
    .select({
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      unitAbbr: productUnits.abbreviation,
      quantitySold: sql<string>`ROUND(SUM(${saleItems.baseQuantity})::numeric, 3)::text`,
      revenue: sql<string>`ROUND(SUM(${saleItems.lineTotal})::numeric, 2)::text`,
      profit: sql<string>`ROUND(SUM(${saleItems.lineProfit})::numeric, 2)::text`,
    })
    .from(saleItems)
    .innerJoin(sales, eq(saleItems.saleId, sales.id))
    .innerJoin(products, eq(saleItems.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(and(...itemConditions))
    .groupBy(products.id, products.name, products.sku, productUnits.abbreviation)
    .orderBy(desc(sql`SUM(${saleItems.lineTotal})`))
    .limit(50);

  const byCategory = await db
    .select({
      categoryId: categories.id,
      categoryName: categories.name,
      revenue: sql<string>`ROUND(SUM(${saleItems.lineTotal})::numeric, 2)::text`,
      profit: sql<string>`ROUND(SUM(${saleItems.lineProfit})::numeric, 2)::text`,
      unitsSold: sql<string>`ROUND(SUM(${saleItems.baseQuantity})::numeric, 2)::text`,
    })
    .from(saleItems)
    .innerJoin(sales, eq(saleItems.saleId, sales.id))
    .innerJoin(products, eq(saleItems.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(...itemConditions))
    .groupBy(categories.id, categories.name)
    .orderBy(desc(sql`SUM(${saleItems.lineTotal})`));

  const byCashier = await db
    .select({
      userId: users.id,
      cashierName: users.fullName,
      transactions: sql<number>`count(*)::int`,
      totalSales: sql<string>`ROUND(SUM(${sales.totalAmount})::numeric, 2)::text`,
      grossProfit: sql<string>`ROUND(SUM(${sales.grossProfit})::numeric, 2)::text`,
    })
    .from(sales)
    .innerJoin(users, eq(sales.userId, users.id))
    .where(
      sql`${sales.status} NOT IN ('cancelled', 'refunded') AND ${sales.saleDate} >= ${start} AND ${sales.saleDate} <= ${end}`
    )
    .groupBy(users.id, users.fullName)
    .orderBy(desc(sql`SUM(${sales.totalAmount})`));

  const byPaymentMethod = await db.execute(sql`
    SELECT
      payment_method AS method,
      COUNT(*)::int AS transactions,
      COALESCE(ROUND(SUM(total_amount)::numeric, 2), 0)::text AS amount
    FROM sales
    WHERE status NOT IN ('cancelled', 'refunded')
      AND sale_date >= ${start}
      AND sale_date <= ${end}
    GROUP BY 1
    ORDER BY SUM(total_amount) DESC
  `);

  const topCustomers = await db.execute(sql`
    SELECT
      c.id AS "customerId",
      c.full_name AS "customerName",
      c.customer_type AS "customerType",
      COUNT(s.id)::int AS orders,
      COALESCE(ROUND(SUM(s.total_amount)::numeric, 2), 0)::text AS "totalSpent",
      COALESCE(ROUND(SUM(s.gross_profit)::numeric, 2), 0)::text AS "grossProfit"
    FROM sales s
    INNER JOIN customers c ON s.customer_id = c.id
    WHERE s.status NOT IN ('cancelled', 'refunded')
      AND s.sale_date >= ${start}
      AND s.sale_date <= ${end}
    GROUP BY c.id, c.full_name, c.customer_type
    ORDER BY SUM(s.total_amount) DESC
    LIMIT 8
  `);

  return {
    periodSeries: periodSeries.rows,
    byProduct,
    byCategory,
    byCashier,
    byPaymentMethod: byPaymentMethod.rows,
    topCustomers: topCustomers.rows,
  };
}

export async function getPurchaseReport(filter: ReportsFilter) {
  const { start, end } = resolveDateRange(filter.startDate, filter.endDate);

  const history = await db
    .select({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplierName: suppliers.name,
      status: purchases.status,
      orderDate: purchases.orderDate,
      totalCost: purchases.totalCost,
      paidAmount: purchases.paidAmount,
      balanceDue: purchases.balanceDue,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(
      sql`${purchases.orderDate} >= ${start} AND ${purchases.orderDate} <= ${end}`
    )
    .orderBy(desc(purchases.orderDate))
    .limit(100);

  const bySupplier = await db
    .select({
      supplierId: suppliers.id,
      supplierName: suppliers.name,
      orderCount: sql<number>`count(${purchases.id})::int`,
      totalPurchased: sql<string>`COALESCE(ROUND(SUM(${purchases.totalCost})::numeric, 2), 0)::text`,
      totalPaid: sql<string>`COALESCE(ROUND(SUM(${purchases.paidAmount})::numeric, 2), 0)::text`,
      outstandingBalance: suppliers.outstandingBalance,
    })
    .from(suppliers)
    .leftJoin(
      purchases,
      sql`${purchases.supplierId} = ${suppliers.id} AND ${purchases.status} != 'cancelled' AND ${purchases.orderDate} >= ${start} AND ${purchases.orderDate} <= ${end}`
    )
    .groupBy(suppliers.id, suppliers.name, suppliers.outstandingBalance)
    .orderBy(desc(suppliers.outstandingBalance), asc(suppliers.name));

  return {
    history,
    bySupplier,
  };
}

export async function getInventoryReport(filter: ReportsFilter) {
  const categoryIds = await resolveCategoryIds(filter.categoryId);
  const todayStr = new Date().toISOString().slice(0, 10);

  const conditions = [sql`${products.status} != 'archived'`];
  if (categoryIds) conditions.push(inArray(products.categoryId, categoryIds));
  if (filter.productId) conditions.push(eq(products.id, filter.productId));

  const currentStock = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      categoryName: categories.name,
      unitAbbr: productUnits.abbreviation,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      stockValuation: sql<string>`ROUND((${products.currentStock} * ${products.purchasePrice})::numeric, 2)::text`,
      retailValuation: sql<string>`ROUND((${products.currentStock} * ${products.sellingPrice})::numeric, 2)::text`,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(and(...conditions))
    .orderBy(asc(products.name));

  const lowStock = currentStock.filter(
    (p) => Number(p.currentStock) > 0 && Number(p.currentStock) <= Number(p.minStockLevel)
  );
  const outOfStock = currentStock.filter((p) => Number(p.currentStock) <= 0);

  const totalCostValuationCents = currentStock.reduce(
    (sum, p) => sum + toCents(p.stockValuation),
    0
  );
  const totalRetailValuationCents = currentStock.reduce(
    (sum, p) => sum + toCents(p.retailValuation),
    0
  );

  const expiredBatches = await db
    .select({
      id: stockBatches.id,
      batchNumber: stockBatches.batchNumber,
      productName: products.name,
      quantityRemaining: stockBatches.quantityRemaining,
      unitAbbr: productUnits.abbreviation,
      expirationDate: stockBatches.expirationDate,
      status: stockBatches.status,
    })
    .from(stockBatches)
    .innerJoin(products, eq(stockBatches.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} < ${todayStr} AND (${stockBatches.quantityRemaining} > 0 OR ${stockBatches.status} = 'expired')`
    )
    .orderBy(desc(stockBatches.expirationDate))
    .limit(100);

  const recentMovements = await db
    .select({
      id: stockMovements.id,
      productName: products.name,
      movementType: stockMovements.movementType,
      quantity: stockMovements.quantity,
      previousStock: stockMovements.previousStock,
      newStock: stockMovements.newStock,
      referenceCode: stockMovements.referenceCode,
      userName: users.fullName,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .innerJoin(users, eq(stockMovements.userId, users.id))
    .orderBy(desc(stockMovements.createdAt))
    .limit(100);

  return {
    summary: {
      totalSkus: currentStock.length,
      totalCostValuation: fromCents(totalCostValuationCents),
      totalRetailValuation: fromCents(totalRetailValuationCents),
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      expiredCount: expiredBatches.length,
    },
    currentStock,
    lowStock,
    outOfStock,
    expiredBatches,
    recentMovements,
  };
}

export async function getFinancialReport(filter: ReportsFilter) {
  const { start, end, startStr, endStr } = resolveDateRange(filter.startDate, filter.endDate);

  const [salesAgg] = await db
    .select({
      revenue: sql<string>`COALESCE(ROUND(SUM(${sales.subtotal} - ${sales.discountAmount})::numeric, 2), 0)::text`,
      taxCollected: sql<string>`COALESCE(ROUND(SUM(${sales.taxAmount})::numeric, 2), 0)::text`,
      grossBilled: sql<string>`COALESCE(ROUND(SUM(${sales.totalAmount})::numeric, 2), 0)::text`,
      cogs: sql<string>`COALESCE(ROUND(SUM(${sales.totalCost})::numeric, 2), 0)::text`,
      grossProfit: sql<string>`COALESCE(ROUND(SUM(${sales.grossProfit})::numeric, 2), 0)::text`,
    })
    .from(sales)
    .where(
      sql`${sales.status} NOT IN ('cancelled', 'refunded') AND ${sales.saleDate} >= ${start} AND ${sales.saleDate} <= ${end}`
    );

  const expenseBreakdown = await db
    .select({
      categoryId: expenseCategories.id,
      categoryName: expenseCategories.name,
      totalAmount: sql<string>`COALESCE(ROUND(SUM(${expenses.amount})::numeric, 2), 0)::text`,
      count: sql<number>`count(${expenses.id})::int`,
    })
    .from(expenseCategories)
    .leftJoin(
      expenses,
      sql`${expenses.expenseCategoryId} = ${expenseCategories.id} AND ${expenses.expenseDate} >= ${startStr} AND ${expenses.expenseDate} <= ${endStr}`
    )
    .groupBy(expenseCategories.id, expenseCategories.name)
    .orderBy(desc(sql`SUM(${expenses.amount})`));

  const operatingExpensesCents = expenseBreakdown.reduce(
    (sum, row) => sum + toCents(row.totalAmount),
    0
  );
  const revenueCents = toCents(salesAgg?.revenue ?? '0');
  const cogsCents = toCents(salesAgg?.cogs ?? '0');
  const grossProfitCents = revenueCents - cogsCents;
  const netOperatingProfitCents = grossProfitCents - operatingExpensesCents;

  // Daily financial trend for analytics visualization
  const dailySalesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC('day', sale_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
      COALESCE(ROUND(SUM(subtotal - discount_amount)::numeric, 2), 0)::float8 AS revenue,
      COALESCE(ROUND(SUM(gross_profit)::numeric, 2), 0)::float8 AS gross_profit
    FROM sales
    WHERE status NOT IN ('cancelled', 'refunded')
      AND sale_date >= ${start}
      AND sale_date <= ${end}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const dailyExpRes = await db.execute(sql`
    SELECT
      expense_date::text AS day,
      COALESCE(ROUND(SUM(amount)::numeric, 2), 0)::float8 AS expenses
    FROM expenses
    WHERE expense_date >= ${startStr}
      AND expense_date <= ${endStr}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const salesDayMap = new Map(
    (dailySalesRes.rows as Array<{ day: string; revenue: number; gross_profit: number }>).map(
      (r) => [r.day, r]
    )
  );
  const expDayMap = new Map(
    (dailyExpRes.rows as Array<{ day: string; expenses: number }>).map((r) => [r.day, r.expenses])
  );

  const financialTrend: Array<{
    date: string;
    revenue: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
  }> = [];

  const cur = new Date(`${startStr}T00:00:00.000Z`);
  const endDay = new Date(`${endStr}T00:00:00.000Z`);
  while (cur <= endDay && financialTrend.length < 366) {
    const key = cur.toISOString().slice(0, 10);
    const sd = salesDayMap.get(key);
    const exp = expDayMap.get(key) ?? 0;
    const gp = sd?.gross_profit ?? 0;
    financialTrend.push({
      date: key,
      revenue: sd?.revenue ?? 0,
      grossProfit: gp,
      expenses: exp,
      netProfit: Number((gp - exp).toFixed(2)),
    });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  const customerBalances = await db
    .select({
      id: customers.id,
      fullName: customers.fullName,
      phone: customers.phone,
      outstandingBalance: customers.outstandingBalance,
    })
    .from(customers)
    .where(sql`${customers.outstandingBalance} > 0`)
    .orderBy(desc(customers.outstandingBalance));

  const supplierBalances = await db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      phone: suppliers.phone,
      outstandingBalance: suppliers.outstandingBalance,
    })
    .from(suppliers)
    .where(sql`${suppliers.outstandingBalance} > 0`)
    .orderBy(desc(suppliers.outstandingBalance));

  const totalCustomerReceivables = fromCents(
    customerBalances.reduce((sum, c) => sum + toCents(c.outstandingBalance), 0)
  );
  const totalSupplierPayables = fromCents(
    supplierBalances.reduce((sum, s) => sum + toCents(s.outstandingBalance), 0)
  );

  return {
    period: { startDate: startStr, endDate: endStr },
    statement: {
      revenue: fromCents(revenueCents),
      taxCollected: salesAgg?.taxCollected ?? '0.00',
      grossBilled: salesAgg?.grossBilled ?? '0.00',
      cogs: fromCents(cogsCents),
      grossProfit: fromCents(grossProfitCents),
      grossMarginPct:
        revenueCents > 0 ? Number(((grossProfitCents / revenueCents) * 100).toFixed(2)) : 0,
      operatingExpenses: fromCents(operatingExpensesCents),
      netOperatingProfit: fromCents(netOperatingProfitCents),
      netMarginPct:
        revenueCents > 0
          ? Number(((netOperatingProfitCents / revenueCents) * 100).toFixed(2))
          : 0,
      totalCustomerReceivables,
      totalSupplierPayables,
    },
    financialTrend,
    expenseBreakdown,
    customerBalances,
    supplierBalances,
  };
}
