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
import { products } from './catalog';
import { suppliers } from './parties';
import { purchases, purchaseItems } from './purchases';
import { users } from './auth';

export const stockBatches = pgTable(
  'stock_batches',
  {
    id: serial('id').primaryKey(),
    batchNumber: varchar('batch_number', { length: 80 }).notNull(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    supplierId: integer('supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    purchaseId: integer('purchase_id').references(() => purchases.id, {
      onDelete: 'set null',
    }),
    purchaseItemId: integer('purchase_item_id').references(() => purchaseItems.id, {
      onDelete: 'set null',
    }),
    quantityReceived: numeric('quantity_received', { precision: 14, scale: 3 }).notNull(),
    quantityRemaining: numeric('quantity_remaining', { precision: 14, scale: 3 }).notNull(),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
    purchaseDate: date('purchase_date').notNull(),
    manufacturingDate: date('manufacturing_date'),
    expirationDate: date('expiration_date'),
    status: varchar('status', { length: 24 }).default('active').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('stock_batches_product_exp_idx').on(table.productId, table.expirationDate),
    index('stock_batches_batch_number_idx').on(table.batchNumber),
    index('stock_batches_status_idx').on(table.status),
    check('stock_batches_qty_remaining_non_neg', sql`${table.quantityRemaining} >= 0`),
  ]
);

export const stockAdjustments = pgTable(
  'stock_adjustments',
  {
    id: serial('id').primaryKey(),
    adjustmentNumber: varchar('adjustment_number', { length: 64 }).notNull().unique(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id').references(() => stockBatches.id, {
      onDelete: 'set null',
    }),
    adjustmentType: varchar('adjustment_type', { length: 32 }).notNull(),
    locationFrom: varchar('location_from', { length: 80 }),
    locationTo: varchar('location_to', { length: 80 }),
    quantity: numeric('quantity', { precision: 14, scale: 3 }).notNull(),
    previousStock: numeric('previous_stock', { precision: 14, scale: 3 }).notNull(),
    newStock: numeric('new_stock', { precision: 14, scale: 3 }).notNull(),
    reason: text('reason').notNull(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('stock_adjustments_product_id_idx').on(table.productId),
    index('stock_adjustments_created_at_idx').on(table.createdAt),
  ]
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id').references(() => stockBatches.id, {
      onDelete: 'set null',
    }),
    movementType: varchar('movement_type', { length: 32 }).notNull(),
    quantity: numeric('quantity', { precision: 14, scale: 3 }).notNull(),
    previousStock: numeric('previous_stock', { precision: 14, scale: 3 }).notNull(),
    newStock: numeric('new_stock', { precision: 14, scale: 3 }).notNull(),
    referenceType: varchar('reference_type', { length: 48 }),
    referenceId: integer('reference_id'),
    referenceCode: varchar('reference_code', { length: 80 }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('stock_movements_product_id_idx').on(table.productId),
    index('stock_movements_type_idx').on(table.movementType),
    index('stock_movements_created_at_idx').on(table.createdAt),
  ]
);
