import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  categories,
  customers,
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

export interface DashboardQuery {
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  startDate?: string;
  endDate?: string;
}

function getDefaultDateWindow(period: DashboardQuery['period']): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  if (period === 'daily') {
    start.setUTCDate(end.getUTCDate() - 13);
  } else if (period === 'weekly') {
    start.setUTCDate(end.getUTCDate() - 7 * 11);
  } else if (period === 'monthly') {
    start.setUTCMonth(end.getUTCMonth() - 11);
    start.setUTCDate(1);
  } else {
    start.setUTCFullYear(end.getUTCFullYear() - 4);
    start.setUTCMonth(0, 1);
  }
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function getTruncUnit(period: DashboardQuery['period']): string {
  switch (period) {
    case 'weekly':
      return 'week';
    case 'monthly':
      return 'month';
    case 'yearly':
      return 'year';
    default:
      return 'day';
  }
}

function buildBucketSequence(
  startStr: string,
  endStr: string,
  period: DashboardQuery['period']
): string[] {
  const start = new Date(`${startStr}T00:00:00.000Z`);
  const end = new Date(`${endStr}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }

  const buckets: string[] = [];
  const cursor = new Date(start);

  if (period === 'weekly') {
    // Align to Monday just like PostgreSQL DATE_TRUNC('week', ...)
    const day = cursor.getUTCDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    cursor.setUTCDate(cursor.getUTCDate() + diffToMon);
    while (cursor <= end && buckets.length < 150) {
      buckets.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }
  } else if (period === 'monthly') {
    cursor.setUTCDate(1);
    while (cursor <= end && buckets.length < 120) {
      buckets.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  } else if (period === 'yearly') {
    cursor.setUTCMonth(0, 1);
    while (cursor <= end && buckets.length < 50) {
      buckets.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    }
  } else {
    while (cursor <= end && buckets.length < 366) {
      buckets.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  return buckets;
}

function buildLast12Months(): string[] {
  const now = new Date();
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  return months;
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current === 0 ? 0 : null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export async function getDashboardOverview(query: DashboardQuery) {
  const defaults = getDefaultDateWindow(query.period);
  const startStr = query.startDate || defaults.start;
  const endStr = query.endDate || defaults.end;
  const startDate = new Date(`${startStr}T00:00:00.000Z`);
  const endDate = new Date(`${endStr}T23:59:59.999Z`);
  const truncUnit = getTruncUnit(query.period);

  // Previous equal-duration comparison window
  const spanMs = Math.max(86400000, endDate.getTime() - startDate.getTime() + 1);
  const prevEndDate = new Date(startDate.getTime() - 1);
  const prevStartDate = new Date(prevEndDate.getTime() - spanMs + 1);
  const prevStartStr = prevStartDate.toISOString().slice(0, 10);
  const prevEndStr = prevEndDate.toISOString().slice(0, 10);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
  const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

  const addDaysStr = (days: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const in7Str = addDaysStr(7);
  const in30Str = addDaysStr(30);
  const in60Str = addDaysStr(60);

  // 1. Product & Inventory KPIs
  const [productKpis] = await db
    .select({
      totalProducts: sql<number>`count(*) FILTER (WHERE ${products.status} != 'archived')::int`,
      activeSkus: sql<number>`count(*) FILTER (WHERE ${products.status} = 'active')::int`,
      healthyStockProducts: sql<number>`count(*) FILTER (WHERE ${products.status} = 'active' AND ${products.currentStock} > ${products.minStockLevel})::int`,
      lowStockProducts: sql<number>`count(*) FILTER (WHERE ${products.status} = 'active' AND ${products.currentStock} > 0 AND ${products.currentStock} <= ${products.minStockLevel})::int`,
      outOfStockProducts: sql<number>`count(*) FILTER (WHERE ${products.status} = 'active' AND ${products.currentStock} <= 0)::int`,
      totalInventoryValue: sql<string>`COALESCE(ROUND(SUM(CASE WHEN ${products.status} != 'archived' THEN ${products.currentStock} * ${products.purchasePrice} ELSE 0 END)::numeric, 2), 0)::text`,
      potentialRetailValue: sql<string>`COALESCE(ROUND(SUM(CASE WHEN ${products.status} != 'archived' THEN ${products.currentStock} * ${products.sellingPrice} ELSE 0 END)::numeric, 2), 0)::text`,
    })
    .from(products);

  const [categoryCount] = await db
    .select({
      totalCategories: sql<number>`count(*) FILTER (WHERE ${categories.status} = 'active')::int`,
    })
    .from(categories);

  const [expiryCount] = await db
    .select({
      expiredCount: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} < ${todayStr} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} != 'depleted')::int`,
      expiring7Count: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${todayStr} AND ${stockBatches.expirationDate} <= ${in7Str} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
      expiringSoonCount: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${todayStr} AND ${stockBatches.expirationDate} <= ${in30Str} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
      expiring60Count: sql<number>`count(*) FILTER (WHERE ${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} >= ${todayStr} AND ${stockBatches.expirationDate} <= ${in60Str} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active')::int`,
    })
    .from(stockBatches);

  const [supplierCount] = await db
    .select({
      totalSuppliers: sql<number>`count(*) FILTER (WHERE ${suppliers.status} = 'active')::int`,
    })
    .from(suppliers);

  const [customerCount] = await db
    .select({
      totalCustomers: sql<number>`count(*) FILTER (WHERE ${customers.isActive} = true AND ${customers.customerType} = 'regular')::int`,
    })
    .from(customers);

  // 2. Today's Sales, Purchases, Profit
  const [todaySales] = await db
    .select({
      totalSalesToday: sql<string>`COALESCE(ROUND(SUM(${sales.subtotal} - ${sales.discountAmount})::numeric, 2), 0)::text`,
      grossProfitToday: sql<string>`COALESCE(ROUND(SUM(${sales.grossProfit})::numeric, 2), 0)::text`,
      salesCountToday: sql<number>`count(*)::int`,
    })
    .from(sales)
    .where(
      sql`${sales.status} NOT IN ('cancelled', 'refunded') AND ${sales.saleDate} >= ${todayStart} AND ${sales.saleDate} <= ${todayEnd}`
    );

  const [todayPurchases] = await db
    .select({
      totalPurchasesToday: sql<string>`COALESCE(ROUND(SUM(${purchases.totalCost})::numeric, 2), 0)::text`,
      purchasesCountToday: sql<number>`count(*)::int`,
    })
    .from(purchases)
    .where(
      sql`${purchases.status} != 'cancelled' AND ${purchases.orderDate} >= ${todayStart} AND ${purchases.orderDate} <= ${todayEnd}`
    );

  const [todayExpenses] = await db
    .select({
      totalExpensesToday: sql<string>`COALESCE(ROUND(SUM(${expenses.amount})::numeric, 2), 0)::text`,
    })
    .from(expenses)
    .where(eq(expenses.expenseDate, todayStr));

  const todayProfit = (
    Number.parseFloat(todaySales?.grossProfitToday ?? '0') -
    Number.parseFloat(todayExpenses?.totalExpensesToday ?? '0')
  ).toFixed(2);

  // 3. Selected Period Summary + Previous Period Comparison
  const [prevSalesAgg] = await db
    .select({
      revenue: sql<number>`COALESCE(ROUND(SUM(${sales.subtotal} - ${sales.discountAmount})::numeric, 2), 0)::float8`,
      grossProfit: sql<number>`COALESCE(ROUND(SUM(${sales.grossProfit})::numeric, 2), 0)::float8`,
    })
    .from(sales)
    .where(
      sql`${sales.status} NOT IN ('cancelled', 'refunded') AND ${sales.saleDate} >= ${prevStartDate} AND ${sales.saleDate} <= ${prevEndDate}`
    );

  const [prevExpAgg] = await db
    .select({
      expenses: sql<number>`COALESCE(ROUND(SUM(${expenses.amount})::numeric, 2), 0)::float8`,
    })
    .from(expenses)
    .where(sql`${expenses.expenseDate} >= ${prevStartStr} AND ${expenses.expenseDate} <= ${prevEndStr}`);

  // 4. Sales Overview & Profit Analysis Series (UTC-aligned buckets)
  const salesSeriesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC(${sql.raw(`'${truncUnit}'`)}, sale_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS bucket,
      COALESCE(ROUND(SUM(subtotal - discount_amount)::numeric, 2), 0)::float8 AS revenue,
      COALESCE(ROUND(SUM(total_cost)::numeric, 2), 0)::float8 AS cogs,
      COALESCE(ROUND(SUM(gross_profit)::numeric, 2), 0)::float8 AS gross_profit,
      COUNT(*)::int AS order_count
    FROM sales
    WHERE status NOT IN ('cancelled', 'refunded')
      AND sale_date >= ${startDate}
      AND sale_date <= ${endDate}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  // 5. Purchase Trends Series
  const purchaseSeriesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC(${sql.raw(`'${truncUnit}'`)}, order_date AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS bucket,
      COALESCE(ROUND(SUM(total_cost)::numeric, 2), 0)::float8 AS total_purchases,
      COUNT(*)::int AS order_count
    FROM purchases
    WHERE status != 'cancelled'
      AND order_date >= ${startDate}
      AND order_date <= ${endDate}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  // 6. Expenses Series for Profit Analysis
  const expenseSeriesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC(${sql.raw(`'${truncUnit}'`)}, expense_date::timestamp), 'YYYY-MM-DD') AS bucket,
      COALESCE(ROUND(SUM(amount)::numeric, 2), 0)::float8 AS expenses
    FROM expenses
    WHERE expense_date >= ${startStr}
      AND expense_date <= ${endStr}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const expByBucket = new Map(
    (expenseSeriesRes.rows as Array<{ bucket: string; expenses: number }>).map((r) => [
      r.bucket,
      r.expenses,
    ])
  );
  const purByBucket = new Map(
    (
      purchaseSeriesRes.rows as Array<{
        bucket: string;
        total_purchases: number;
        order_count: number;
      }>
    ).map((r) => [r.bucket, r])
  );
  const salesByBucket = new Map(
    (
      salesSeriesRes.rows as Array<{
        bucket: string;
        revenue: number;
        cogs: number;
        gross_profit: number;
        order_count: number;
      }>
    ).map((r) => [r.bucket, r])
  );

  const continuousBuckets = buildBucketSequence(startStr, endStr, query.period);
  const allBuckets = Array.from(
    new Set([
      ...continuousBuckets,
      ...Array.from(salesByBucket.keys()),
      ...Array.from(purByBucket.keys()),
      ...Array.from(expByBucket.keys()),
    ])
  ).sort();

  const trendSeries = allBuckets.map((bucket) => {
    const s = salesByBucket.get(bucket);
    const p = purByBucket.get(bucket);
    const exp = expByBucket.get(bucket) ?? 0;
    const revenue = s?.revenue ?? 0;
    const cogs = s?.cogs ?? 0;
    const grossProfit = s?.gross_profit ?? 0;
    const netProfit = Number((grossProfit - exp).toFixed(2));
    return {
      period: bucket,
      revenue,
      cogs,
      grossProfit,
      expenses: exp,
      netProfit,
      purchases: p?.total_purchases ?? 0,
      purchaseCount: p?.order_count ?? 0,
      salesCount: s?.order_count ?? 0,
    };
  });

  const periodRevenue = Number(
    trendSeries.reduce((sum, r) => sum + r.revenue, 0).toFixed(2)
  );
  const periodCogs = Number(trendSeries.reduce((sum, r) => sum + r.cogs, 0).toFixed(2));
  const periodGrossProfit = Number(
    trendSeries.reduce((sum, r) => sum + r.grossProfit, 0).toFixed(2)
  );
  const periodExpenses = Number(
    trendSeries.reduce((sum, r) => sum + r.expenses, 0).toFixed(2)
  );
  const periodNetProfit = Number((periodGrossProfit - periodExpenses).toFixed(2));
  const periodPurchases = Number(
    trendSeries.reduce((sum, r) => sum + r.purchases, 0).toFixed(2)
  );
  const periodSalesCount = trendSeries.reduce((sum, r) => sum + r.salesCount, 0);

  const prevNetProfit = (prevSalesAgg?.grossProfit ?? 0) - (prevExpAgg?.expenses ?? 0);

  // 7. Monthly Revenue, Purchases & Net Profit (continuous 12 months)
  const twelveMonthsList = buildLast12Months();
  const monthlyStartStr = `${twelveMonthsList[0]}-01`;
  const monthlyStartDate = new Date(`${monthlyStartStr}T00:00:00.000Z`);

  const monthlySalesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC('month', sale_date AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
      COALESCE(ROUND(SUM(subtotal - discount_amount)::numeric, 2), 0)::float8 AS revenue,
      COALESCE(ROUND(SUM(total_cost)::numeric, 2), 0)::float8 AS cogs,
      COALESCE(ROUND(SUM(gross_profit)::numeric, 2), 0)::float8 AS gross_profit
    FROM sales
    WHERE status NOT IN ('cancelled', 'refunded')
      AND sale_date >= ${monthlyStartDate}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const monthlyPurchasesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC('month', order_date AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
      COALESCE(ROUND(SUM(total_cost)::numeric, 2), 0)::float8 AS purchases
    FROM purchases
    WHERE status != 'cancelled'
      AND order_date >= ${monthlyStartDate}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const monthlyExpensesRes = await db.execute(sql`
    SELECT
      TO_CHAR(DATE_TRUNC('month', expense_date::timestamp), 'YYYY-MM') AS month,
      COALESCE(ROUND(SUM(amount)::numeric, 2), 0)::float8 AS expenses
    FROM expenses
    WHERE expense_date >= ${monthlyStartStr}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const mSalesMap = new Map(
    (
      monthlySalesRes.rows as Array<{
        month: string;
        revenue: number;
        cogs: number;
        gross_profit: number;
      }>
    ).map((r) => [r.month, r])
  );
  const mPurchasesMap = new Map(
    (monthlyPurchasesRes.rows as Array<{ month: string; purchases: number }>).map((r) => [
      r.month,
      r.purchases,
    ])
  );
  const mExpensesMap = new Map(
    (monthlyExpensesRes.rows as Array<{ month: string; expenses: number }>).map((r) => [
      r.month,
      r.expenses,
    ])
  );

  const monthlyRevenue = twelveMonthsList.map((month) => {
    const ms = mSalesMap.get(month);
    const pur = mPurchasesMap.get(month) ?? 0;
    const exp = mExpensesMap.get(month) ?? 0;
    const grossProfit = ms?.gross_profit ?? 0;
    return {
      month,
      revenue: ms?.revenue ?? 0,
      cogs: ms?.cogs ?? 0,
      gross_profit: grossProfit,
      purchases: pur,
      expenses: exp,
      net_profit: Number((grossProfit - exp).toFixed(2)),
    };
  });

  // 8. Best-selling products
  const bestSelling = await db
    .select({
      productId: saleItems.productId,
      productName: products.name,
      sku: products.sku,
      unitAbbr: productUnits.abbreviation,
      quantitySold: sql<string>`ROUND(SUM(${saleItems.baseQuantity})::numeric, 2)::text`,
      revenue: sql<string>`ROUND(SUM(${saleItems.lineTotal})::numeric, 2)::text`,
      profit: sql<string>`ROUND(SUM(${saleItems.lineProfit})::numeric, 2)::text`,
    })
    .from(saleItems)
    .innerJoin(sales, eq(saleItems.saleId, sales.id))
    .innerJoin(products, eq(saleItems.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(
      sql`${sales.status} NOT IN ('cancelled', 'refunded') AND ${sales.saleDate} >= ${startDate} AND ${sales.saleDate} <= ${endDate}`
    )
    .groupBy(saleItems.productId, products.name, products.sku, productUnits.abbreviation)
    .orderBy(desc(sql`SUM(${saleItems.lineTotal})`))
    .limit(8);

  // 9. Inventory Distribution by Category (exclude zero-value slices for clean chart rendering)
  const inventoryByCategoryRes = await db.execute(sql`
    SELECT
      COALESCE(parent.name, c.name) AS category,
      COUNT(p.id)::int AS product_count,
      COALESCE(ROUND(SUM(p.current_stock * p.purchase_price)::numeric, 2), 0)::float8 AS stock_value,
      COALESCE(ROUND(SUM(p.current_stock * p.selling_price)::numeric, 2), 0)::float8 AS retail_value
    FROM products p
    INNER JOIN categories c ON p.category_id = c.id
    LEFT JOIN categories parent ON c.parent_id = parent.id
    WHERE p.status != 'archived'
    GROUP BY 1
    HAVING COALESCE(SUM(p.current_stock * p.purchase_price), 0) > 0
    ORDER BY stock_value DESC
  `);

  const invCatRows = inventoryByCategoryRes.rows as Array<{
    category: string;
    product_count: number;
    stock_value: number;
    retail_value: number;
  }>;
  const totalInvCatVal = invCatRows.reduce((s, r) => s + r.stock_value, 0);
  const inventoryByCategory = invCatRows.map((r) => ({
    ...r,
    percentage: totalInvCatVal > 0 ? Number(((r.stock_value / totalInvCatVal) * 100).toFixed(1)) : 0,
  }));

  // 10. Payment Method Breakdown in Period
  const paymentMethodsRes = await db.execute(sql`
    SELECT
      payment_method AS method,
      COUNT(*)::int AS count,
      COALESCE(ROUND(SUM(total_amount)::numeric, 2), 0)::float8 AS amount
    FROM sales
    WHERE status NOT IN ('cancelled', 'refunded')
      AND sale_date >= ${startDate}
      AND sale_date <= ${endDate}
    GROUP BY 1
    ORDER BY amount DESC
  `);

  const payRows = paymentMethodsRes.rows as Array<{
    method: string;
    count: number;
    amount: number;
  }>;
  const totalPayAmt = payRows.reduce((s, r) => s + r.amount, 0);
  const paymentMethods = payRows.map((r) => ({
    ...r,
    percentage: totalPayAmt > 0 ? Number(((r.amount / totalPayAmt) * 100).toFixed(1)) : 0,
  }));

  // 11. Recent Activity Lists
  const recentSales = await db
    .select({
      id: sales.id,
      invoiceNumber: sales.invoiceNumber,
      customerName: customers.fullName,
      totalAmount: sales.totalAmount,
      status: sales.status,
      saleDate: sales.saleDate,
    })
    .from(sales)
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .orderBy(desc(sales.saleDate))
    .limit(5);

  const recentPurchases = await db
    .select({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplierName: suppliers.name,
      totalCost: purchases.totalCost,
      status: purchases.status,
      orderDate: purchases.orderDate,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .orderBy(desc(purchases.orderDate))
    .limit(5);

  const recentMovements = await db
    .select({
      id: stockMovements.id,
      productName: products.name,
      unitAbbr: productUnits.abbreviation,
      movementType: stockMovements.movementType,
      quantity: stockMovements.quantity,
      newStock: stockMovements.newStock,
      userName: users.fullName,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .innerJoin(users, eq(stockMovements.userId, users.id))
    .orderBy(desc(stockMovements.createdAt))
    .limit(6);

  // 12. Important Business Alerts
  const lowStockList = await db
    .select({
      id: products.id,
      name: products.name,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      unitAbbr: productUnits.abbreviation,
    })
    .from(products)
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .where(sql`${products.status} = 'active' AND ${products.currentStock} <= ${products.minStockLevel}`)
    .orderBy(products.currentStock)
    .limit(6);

  const expiringList = await db
    .select({
      id: stockBatches.id,
      batchNumber: stockBatches.batchNumber,
      productName: products.name,
      expirationDate: stockBatches.expirationDate,
      quantityRemaining: stockBatches.quantityRemaining,
    })
    .from(stockBatches)
    .innerJoin(products, eq(stockBatches.productId, products.id))
    .where(
      sql`${stockBatches.expirationDate} IS NOT NULL AND ${stockBatches.expirationDate} <= ${in30Str} AND ${stockBatches.quantityRemaining} > 0 AND ${stockBatches.status} = 'active'`
    )
    .orderBy(stockBatches.expirationDate)
    .limit(6);

  return {
    kpis: {
      totalProducts: productKpis?.totalProducts ?? 0,
      totalCategories: categoryCount?.totalCategories ?? 0,
      totalInventoryValue: productKpis?.totalInventoryValue ?? '0.00',
      potentialRetailValue: productKpis?.potentialRetailValue ?? '0.00',
      totalSalesToday: todaySales?.totalSalesToday ?? '0.00',
      salesCountToday: todaySales?.salesCountToday ?? 0,
      totalPurchasesToday: todayPurchases?.totalPurchasesToday ?? '0.00',
      purchasesCountToday: todayPurchases?.purchasesCountToday ?? 0,
      todayExpenses: todayExpenses?.totalExpensesToday ?? '0.00',
      todayGrossProfit: todaySales?.grossProfitToday ?? '0.00',
      todayProfit,
      healthyStockProducts: productKpis?.healthyStockProducts ?? 0,
      lowStockProducts: productKpis?.lowStockProducts ?? 0,
      outOfStockProducts: productKpis?.outOfStockProducts ?? 0,
      expiringSoonProducts: expiryCount?.expiringSoonCount ?? 0,
      expiredProducts: expiryCount?.expiredCount ?? 0,
      totalSuppliers: supplierCount?.totalSuppliers ?? 0,
      totalCustomers: customerCount?.totalCustomers ?? 0,
    },
    periodSummary: {
      startDate: startStr,
      endDate: endStr,
      period: query.period,
      revenue: periodRevenue.toFixed(2),
      cogs: periodCogs.toFixed(2),
      grossProfit: periodGrossProfit.toFixed(2),
      grossMarginPct:
        periodRevenue > 0 ? Number(((periodGrossProfit / periodRevenue) * 100).toFixed(1)) : 0,
      expenses: periodExpenses.toFixed(2),
      netProfit: periodNetProfit.toFixed(2),
      netMarginPct:
        periodRevenue > 0 ? Number(((periodNetProfit / periodRevenue) * 100).toFixed(1)) : 0,
      purchases: periodPurchases.toFixed(2),
      salesCount: periodSalesCount,
      avgOrderValue:
        periodSalesCount > 0 ? (periodRevenue / periodSalesCount).toFixed(2) : '0.00',
      revenueDeltaPct: calcDeltaPct(periodRevenue, prevSalesAgg?.revenue ?? 0),
      profitDeltaPct: calcDeltaPct(periodNetProfit, prevNetProfit),
    },
    stockHealth: {
      totalActiveSkus: productKpis?.activeSkus ?? 0,
      healthyCount: productKpis?.healthyStockProducts ?? 0,
      lowStockCount: productKpis?.lowStockProducts ?? 0,
      outOfStockCount: productKpis?.outOfStockProducts ?? 0,
      expiredCount: expiryCount?.expiredCount ?? 0,
      expiring7Count: expiryCount?.expiring7Count ?? 0,
      expiring30Count: expiryCount?.expiringSoonCount ?? 0,
      expiring60Count: expiryCount?.expiring60Count ?? 0,
    },
    charts: {
      trendSeries,
      monthlyRevenue,
      bestSellingProducts: bestSelling.map((b) => {
        const rev = Number.parseFloat(b.revenue);
        const prof = Number.parseFloat(b.profit);
        return {
          ...b,
          quantitySold: Number.parseFloat(b.quantitySold),
          revenue: rev,
          profit: prof,
          marginPct: rev > 0 ? Number(((prof / rev) * 100).toFixed(1)) : 0,
        };
      }),
      inventoryByCategory,
      paymentMethods,
    },
    recentSales,
    recentPurchases,
    recentMovements,
    alerts: {
      lowStock: lowStockList,
      expiring: expiringList,
    },
  };
}
