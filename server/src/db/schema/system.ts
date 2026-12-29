import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    type: varchar('type', { length: 48 }).notNull(),
    severity: varchar('severity', { length: 24 }).default('info').notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    message: text('message').notNull(),
    entityType: varchar('entity_type', { length: 48 }),
    entityId: integer('entity_id'),
    dedupeKey: varchar('dedupe_key', { length: 160 }).unique(),
    isRead: boolean('is_read').default(false).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('notifications_is_read_idx').on(table.isRead),
    index('notifications_type_idx').on(table.type),
    index('notifications_created_at_idx').on(table.createdAt),
  ]
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 80 }).notNull(),
    module: varchar('module', { length: 64 }).notNull(),
    entityType: varchar('entity_type', { length: 64 }),
    entityId: integer('entity_id'),
    entityLabel: varchar('entity_label', { length: 180 }),
    details: jsonb('details'),
    ipAddress: varchar('ip_address', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_user_id_idx').on(table.userId),
    index('activity_logs_module_idx').on(table.module),
    index('activity_logs_created_at_idx').on(table.createdAt),
  ]
);

export const businessSettings = pgTable('business_settings', {
  id: serial('id').primaryKey(),
  businessName: varchar('business_name', { length: 160 }).default('Murad Shop').notNull(),
  businessLogoUrl: text('business_logo_url'),
  businessAddress: text('business_address'),
  businessPhone: varchar('business_phone', { length: 64 }),
  currency: varchar('currency', { length: 16 }).default('ETB').notNull(),
  dateFormat: varchar('date_format', { length: 32 }).default('YYYY-MM-DD').notNull(),
  timezone: varchar('timezone', { length: 64 }).default('Africa/Addis_Ababa').notNull(),
  taxEnabled: boolean('tax_enabled').default(false).notNull(),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).default('15.00').notNull(),
  taxLabel: varchar('tax_label', { length: 32 }).default('VAT').notNull(),
  receiptHeader: text('receipt_header'),
  receiptFooter: text('receipt_footer').default('Thank you for shopping at Murad Shop!'),
  showTaxOnReceipt: boolean('show_tax_on_receipt').default(true).notNull(),
  defaultLowStockThreshold: integer('default_low_stock_threshold').default(10).notNull(),
  allowNegativeStock: boolean('allow_negative_stock').default(false).notNull(),
  paymentMethods: jsonb('payment_methods')
    .$type<string[]>()
    .default(['Cash', 'Bank Transfer', 'Mobile Money'])
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
