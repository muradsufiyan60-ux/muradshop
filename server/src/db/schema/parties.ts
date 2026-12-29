import {
  pgTable,
  serial,
  varchar,
  text,
  numeric,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const suppliers = pgTable(
  'suppliers',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 160 }).notNull(),
    contactPerson: varchar('contact_person', { length: 120 }),
    phone: varchar('phone', { length: 40 }).notNull(),
    email: varchar('email', { length: 160 }),
    address: text('address'),
    businessDescription: text('business_description'),
    outstandingBalance: numeric('outstanding_balance', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    status: varchar('status', { length: 24 }).default('active').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('suppliers_name_idx').on(table.name),
    index('suppliers_status_idx').on(table.status),
  ]
);

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    fullName: varchar('full_name', { length: 160 }).notNull(),
    phone: varchar('phone', { length: 40 }),
    email: varchar('email', { length: 160 }),
    address: text('address'),
    customerType: varchar('customer_type', { length: 24 }).default('regular').notNull(),
    outstandingBalance: numeric('outstanding_balance', { precision: 12, scale: 2 })
      .default('0.00')
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('customers_name_idx').on(table.fullName),
    index('customers_phone_idx').on(table.phone),
    index('customers_type_idx').on(table.customerType),
  ]
);
