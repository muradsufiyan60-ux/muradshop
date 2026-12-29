import { relations } from 'drizzle-orm';
import { roles, permissions, rolePermissions, users } from './auth';
import { suppliers, customers } from './parties';
import { categories, productUnits, products, unitConversions } from './catalog';
import { purchases, purchaseItems, purchasePayments } from './purchases';
import { stockBatches, stockAdjustments, stockMovements } from './inventory';
import { sales, saleItems, salePayments } from './sales';
import { expenseCategories, expenses } from './finance';
import { activityLogs } from './system';

export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
  rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  purchases: many(purchases),
  sales: many(sales),
  expenses: many(expenses),
  activityLogs: many(activityLogs),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'categoryParent',
  }),
  children: many(categories, { relationName: 'categoryParent' }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  supplier: one(suppliers, { fields: [products.supplierId], references: [suppliers.id] }),
  baseUnit: one(productUnits, { fields: [products.baseUnitId], references: [productUnits.id] }),
  unitConversions: many(unitConversions),
  batches: many(stockBatches),
  movements: many(stockMovements),
  adjustments: many(stockAdjustments),
}));

export const unitConversionsRelations = relations(unitConversions, ({ one }) => ({
  product: one(products, { fields: [unitConversions.productId], references: [products.id] }),
  fromUnit: one(productUnits, {
    fields: [unitConversions.fromUnitId],
    references: [productUnits.id],
  }),
  toUnit: one(productUnits, {
    fields: [unitConversions.toUnitId],
    references: [productUnits.id],
  }),
}));

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  products: many(products),
  purchases: many(purchases),
  payments: many(purchasePayments),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  sales: many(sales),
  payments: many(salePayments),
}));

export const purchasesRelations = relations(purchases, ({ one, many }) => ({
  supplier: one(suppliers, { fields: [purchases.supplierId], references: [suppliers.id] }),
  user: one(users, { fields: [purchases.userId], references: [users.id] }),
  items: many(purchaseItems),
  payments: many(purchasePayments),
}));

export const purchaseItemsRelations = relations(purchaseItems, ({ one }) => ({
  purchase: one(purchases, { fields: [purchaseItems.purchaseId], references: [purchases.id] }),
  product: one(products, { fields: [purchaseItems.productId], references: [products.id] }),
  unit: one(productUnits, { fields: [purchaseItems.unitId], references: [productUnits.id] }),
}));

export const purchasePaymentsRelations = relations(purchasePayments, ({ one }) => ({
  purchase: one(purchases, { fields: [purchasePayments.purchaseId], references: [purchases.id] }),
  supplier: one(suppliers, { fields: [purchasePayments.supplierId], references: [suppliers.id] }),
  user: one(users, { fields: [purchasePayments.userId], references: [users.id] }),
}));

export const stockBatchesRelations = relations(stockBatches, ({ one }) => ({
  product: one(products, { fields: [stockBatches.productId], references: [products.id] }),
  supplier: one(suppliers, { fields: [stockBatches.supplierId], references: [suppliers.id] }),
  purchase: one(purchases, { fields: [stockBatches.purchaseId], references: [purchases.id] }),
}));

export const stockAdjustmentsRelations = relations(stockAdjustments, ({ one }) => ({
  product: one(products, { fields: [stockAdjustments.productId], references: [products.id] }),
  batch: one(stockBatches, { fields: [stockAdjustments.batchId], references: [stockBatches.id] }),
  user: one(users, { fields: [stockAdjustments.userId], references: [users.id] }),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  product: one(products, { fields: [stockMovements.productId], references: [products.id] }),
  batch: one(stockBatches, { fields: [stockMovements.batchId], references: [stockBatches.id] }),
  user: one(users, { fields: [stockMovements.userId], references: [users.id] }),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  customer: one(customers, { fields: [sales.customerId], references: [customers.id] }),
  user: one(users, { fields: [sales.userId], references: [users.id] }),
  items: many(saleItems),
  payments: many(salePayments),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, { fields: [saleItems.saleId], references: [sales.id] }),
  product: one(products, { fields: [saleItems.productId], references: [products.id] }),
  unit: one(productUnits, { fields: [saleItems.unitId], references: [productUnits.id] }),
  batch: one(stockBatches, { fields: [saleItems.batchId], references: [stockBatches.id] }),
}));

export const salePaymentsRelations = relations(salePayments, ({ one }) => ({
  sale: one(sales, { fields: [salePayments.saleId], references: [sales.id] }),
  customer: one(customers, { fields: [salePayments.customerId], references: [customers.id] }),
  user: one(users, { fields: [salePayments.userId], references: [users.id] }),
}));

export const expenseCategoriesRelations = relations(expenseCategories, ({ many }) => ({
  expenses: many(expenses),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  category: one(expenseCategories, {
    fields: [expenses.expenseCategoryId],
    references: [expenseCategories.id],
  }),
  recordedBy: one(users, { fields: [expenses.recordedById], references: [users.id] }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, { fields: [activityLogs.userId], references: [users.id] }),
}));
