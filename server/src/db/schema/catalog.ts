import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  check,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { suppliers } from './parties';

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 140 }).notNull().unique(),
    description: text('description'),
    icon: varchar('icon', { length: 64 }),
    imageUrl: text('image_url'),
    parentId: integer('parent_id').references((): AnyPgColumn => categories.id, {
      onDelete: 'restrict',
    }),
    status: varchar('status', { length: 24 }).default('active').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('categories_parent_id_idx').on(table.parentId),
    index('categories_status_idx').on(table.status),
  ]
);

export const productUnits = pgTable('product_units', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 64 }).notNull().unique(),
  abbreviation: varchar('abbreviation', { length: 24 }).notNull().unique(),
  unitType: varchar('unit_type', { length: 32 }).notNull(),
  isBaseUnit: boolean('is_base_unit').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 180 }).notNull(),
    sku: varchar('sku', { length: 80 }).notNull().unique(),
    barcode: varchar('barcode', { length: 80 }).unique(),
    imageUrl: text('image_url'),
    description: text('description'),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    supplierId: integer('supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    baseUnitId: integer('base_unit_id')
      .notNull()
      .references(() => productUnits.id, { onDelete: 'restrict' }),
    purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }).notNull(),
    sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull(),
    currentStock: numeric('current_stock', { precision: 14, scale: 3 })
      .default('0.000')
      .notNull(),
    minStockLevel: numeric('min_stock_level', { precision: 14, scale: 3 })
      .default('0.000')
      .notNull(),
    trackExpiration: boolean('track_expiration').default(true).notNull(),
    status: varchar('status', { length: 24 }).default('active').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('products_category_id_idx').on(table.categoryId),
    index('products_supplier_id_idx').on(table.supplierId),
    index('products_status_idx').on(table.status),
    index('products_name_idx').on(table.name),
    check('products_purchase_price_non_neg', sql`${table.purchasePrice} >= 0`),
    check('products_selling_price_non_neg', sql`${table.sellingPrice} >= 0`),
    check('products_min_stock_non_neg', sql`${table.minStockLevel} >= 0`),
  ]
);

export const unitConversions = pgTable(
  'unit_conversions',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'cascade',
    }),
    fromUnitId: integer('from_unit_id')
      .notNull()
      .references(() => productUnits.id, { onDelete: 'restrict' }),
    toUnitId: integer('to_unit_id')
      .notNull()
      .references(() => productUnits.id, { onDelete: 'restrict' }),
    conversionFactor: numeric('conversion_factor', { precision: 14, scale: 6 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('unit_conversions_product_idx').on(table.productId),
    uniqueIndex('unit_conversions_product_pair_uidx')
      .on(table.productId, table.fromUnitId, table.toUnitId)
      .where(sql`${table.productId} IS NOT NULL`),
    uniqueIndex('unit_conversions_global_pair_uidx')
      .on(table.fromUnitId, table.toUnitId)
      .where(sql`${table.productId} IS NULL`),
    check('unit_conversions_positive_factor', sql`${table.conversionFactor} > 0`),
  ]
);
