import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  timestamp,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { customers } from './parties';
import { users } from './auth';
import { products, productUnits } from './catalog';
import { stockBatches } from './inventory';

export const sales = pgTable(
  'sales',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: varchar('invoice_number', { length: 64 }).notNull().unique(),
    customerId: integer('customer_id').references(() => customers.id, {
      onDelete: 'restrict',
    }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).default('completed').notNull(),
    saleDate: timestamp('sale_date', { withTimezone: true }).defaultNow().notNull(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
    balanceDue: numeric('balance_due', { precision: 12, scale: 2 }).default('0.00').notNull(),
    totalCost: numeric('total_cost', { precision: 12, scale: 2 }).default('0.00').notNull(),
    grossProfit: numeric('gross_profit', { precision: 12, scale: 2 }).default('0.00').notNull(),
    paymentMethod: varchar('payment_method', { length: 48 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('sales_customer_id_idx').on(table.customerId),
    index('sales_user_id_idx').on(table.userId),
    index('sales_status_idx').on(table.status),
    index('sales_sale_date_idx').on(table.saleDate),
    check('sales_total_non_neg', sql`${table.totalAmount} >= 0`),
    check('sales_paid_non_neg', sql`${table.paidAmount} >= 0`),
  ]
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: serial('id').primaryKey(),
    saleId: integer('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    unitId: integer('unit_id')
      .notNull()
      .references(() => productUnits.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id').references(() => stockBatches.id, {
      onDelete: 'set null',
    }),
    quantity: numeric('quantity', { precision: 14, scale: 3 }).notNull(),
    baseQuantity: numeric('base_quantity', { precision: 14, scale: 3 }).notNull(),
    quantityReturned: numeric('quantity_returned', { precision: 14, scale: 3 })
      .default('0.000')
      .notNull(),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
    lineProfit: numeric('line_profit', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index('sale_items_sale_id_idx').on(table.saleId),
    index('sale_items_product_id_idx').on(table.productId),
    check('sale_items_qty_pos', sql`${table.quantity} > 0`),
  ]
);

export const salePayments = pgTable(
  'sale_payments',
  {
    id: serial('id').primaryKey(),
    saleId: integer('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id').references(() => customers.id, {
      onDelete: 'restrict',
    }),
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
    index('sale_payments_sale_id_idx').on(table.saleId),
    index('sale_payments_customer_id_idx').on(table.customerId),
    check('sale_payments_amount_pos', sql`${table.amount} > 0`),
  ]
);
