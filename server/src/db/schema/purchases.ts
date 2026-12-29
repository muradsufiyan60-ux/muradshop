import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  date,
  timestamp,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { suppliers } from './parties';
import { users } from './auth';
import { products, productUnits } from './catalog';

export const purchases = pgTable(
  'purchases',
  {
    id: serial('id').primaryKey(),
    purchaseNumber: varchar('purchase_number', { length: 64 }).notNull().unique(),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 }).default('draft').notNull(),
    orderDate: timestamp('order_date', { withTimezone: true }).defaultNow().notNull(),
    expectedDate: timestamp('expected_date', { withTimezone: true }),
    receivedDate: timestamp('received_date', { withTimezone: true }),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).default('0.00').notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    additionalCosts: numeric('additional_costs', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    totalCost: numeric('total_cost', { precision: 12, scale: 2 }).default('0.00').notNull(),
    paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
    balanceDue: numeric('balance_due', { precision: 12, scale: 2 }).default('0.00').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('purchases_supplier_id_idx').on(table.supplierId),
    index('purchases_status_idx').on(table.status),
    index('purchases_order_date_idx').on(table.orderDate),
    check('purchases_total_non_neg', sql`${table.totalCost} >= 0`),
    check('purchases_paid_non_neg', sql`${table.paidAmount} >= 0`),
  ]
);

export const purchaseItems = pgTable(
  'purchase_items',
  {
    id: serial('id').primaryKey(),
    purchaseId: integer('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    unitId: integer('unit_id')
      .notNull()
      .references(() => productUnits.id, { onDelete: 'restrict' }),
    quantityOrdered: numeric('quantity_ordered', { precision: 14, scale: 3 }).notNull(),
    quantityReceived: numeric('quantity_received', { precision: 14, scale: 3 })
      .default('0.000')
      .notNull(),
    quantityReturned: numeric('quantity_returned', { precision: 14, scale: 3 })
      .default('0.000')
      .notNull(),
    baseMultiplier: numeric('base_multiplier', { precision: 14, scale: 6 }).notNull(),
    unitPurchasePrice: numeric('unit_purchase_price', { precision: 12, scale: 2 }).notNull(),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
    batchNumber: varchar('batch_number', { length: 80 }),
    manufacturingDate: date('manufacturing_date'),
    expirationDate: date('expiration_date'),
  },
  (table) => [
    index('purchase_items_purchase_id_idx').on(table.purchaseId),
    index('purchase_items_product_id_idx').on(table.productId),
    check('purchase_items_qty_pos', sql`${table.quantityOrdered} > 0`),
  ]
);

export const purchasePayments = pgTable(
  'purchase_payments',
  {
    id: serial('id').primaryKey(),
    purchaseId: integer('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'cascade' }),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: varchar('payment_method', { length: 48 }).notNull(),
    reference: varchar('reference', { length: 120 }),
    paymentDate: timestamp('payment_date', { withTimezone: true }).defaultNow().notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('purchase_payments_purchase_id_idx').on(table.purchaseId),
    index('purchase_payments_supplier_id_idx').on(table.supplierId),
    check('purchase_payments_amount_pos', sql`${table.amount} > 0`),
  ]
);
