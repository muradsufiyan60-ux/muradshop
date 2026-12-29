import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  customers,
  notifications,
  products,
  purchases,
  stockBatches,
  suppliers,
} from '../../db/schema/index';
import { NotFoundError } from '../../utils/errors';

export async function syncSystemNotifications() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);

  const candidates: Array<{
    type: string;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    entityType: string;
    entityId: number;
    dedupeKey: string;
  }> = [];

  // 1. Out-of-stock & Low-stock products
  const stockAlerts = await db
    .select({
      id: products.id,
      name: products.name,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
    })
    .from(products)
    .where(sql`${products.status} = 'active' AND ${products.currentStock} <= ${products.minStockLevel}`);

  for (const p of stockAlerts) {
    const isOut = Number(p.currentStock) <= 0;
    candidates.push({
      type: isOut ? 'out_of_stock' : 'low_stock',
      severity: isOut ? 'critical' : 'warning',
      title: isOut ? `Out of stock: ${p.name}` : `Low stock: ${p.name}`,
      message: isOut
        ? `${p.name} has 0 stock remaining.`
        : `${p.name} is at ${p.currentStock} (threshold: ${p.minStockLevel}).`,
      entityType: 'product',
      entityId: p.id,
      dedupeKey: `${isOut ? 'out_of_stock' : 'low_stock'}:product:${p.id}`,
    });
  }

  // 2. Expired & Expiring batches
  const batchAlerts = await db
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
    );

  for (const b of batchAlerts) {
    const isExpired = b.expirationDate! < todayStr;
    candidates.push({
      type: isExpired ? 'expired' : 'expiring_soon',
      severity: isExpired ? 'critical' : 'warning',
      title: isExpired ? `Expired batch: ${b.productName}` : `Expiring soon: ${b.productName}`,
      message: `Batch ${b.batchNumber} (${b.quantityRemaining} remaining) ${
        isExpired ? 'expired on' : 'expires on'
      } ${b.expirationDate}.`,
      entityType: 'stock_batch',
      entityId: b.id,
      dedupeKey: `${isExpired ? 'expired' : 'expiring'}:batch:${b.id}`,
    });
  }

  // 3. Unpaid purchases
  const unpaidPurchases = await db
    .select({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplierName: suppliers.name,
      balanceDue: purchases.balanceDue,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(sql`${purchases.status} IN ('ordered', 'partially_received', 'received') AND ${purchases.balanceDue} > 0`)
    .limit(20);

  for (const po of unpaidPurchases) {
    candidates.push({
      type: 'unpaid_purchase',
      severity: 'info',
      title: `Unpaid purchase: ${po.purchaseNumber}`,
      message: `Outstanding payable of ${po.balanceDue} to ${po.supplierName}.`,
      entityType: 'purchase',
      entityId: po.id,
      dedupeKey: `unpaid_purchase:${po.id}`,
    });
  }

  // 4. Customer balances
  const customerBalances = await db
    .select({
      id: customers.id,
      fullName: customers.fullName,
      outstandingBalance: customers.outstandingBalance,
    })
    .from(customers)
    .where(sql`${customers.outstandingBalance} > 0`)
    .limit(20);

  for (const c of customerBalances) {
    candidates.push({
      type: 'customer_balance',
      severity: 'info',
      title: `Customer balance due: ${c.fullName}`,
      message: `${c.fullName} has an outstanding balance of ${c.outstandingBalance}.`,
      entityType: 'customer',
      entityId: c.id,
      dedupeKey: `customer_balance:${c.id}`,
    });
  }

  for (const cand of candidates) {
    await db
      .insert(notifications)
      .values(cand)
      .onConflictDoUpdate({
        target: notifications.dedupeKey,
        set: {
          title: cand.title,
          message: cand.message,
          severity: cand.severity,
        },
      });
  }
}

export async function listNotifications(filter: { unreadOnly?: boolean; type?: string }) {
  await syncSystemNotifications();

  const conditions = [];
  if (filter.unreadOnly) conditions.push(eq(notifications.isRead, false));
  if (filter.type && filter.type !== 'all') conditions.push(eq(notifications.type, filter.type));

  const items = await db
    .select()
    .from(notifications)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(eq(notifications.isRead, true), desc(notifications.createdAt))
    .limit(100);

  const [{ unreadCount }] = await db
    .select({ unreadCount: sql<number>`count(*)::int` })
    .from(notifications)
    .where(eq(notifications.isRead, false));

  return { items, unreadCount };
}

export async function markAsRead(id: number) {
  const [updated] = await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(eq(notifications.id, id))
    .returning();
  if (!updated) throw new NotFoundError('Notification not found');
  return updated;
}

export async function markAllAsRead() {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(eq(notifications.isRead, false));
}
