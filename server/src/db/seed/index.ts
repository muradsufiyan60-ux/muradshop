import { and, eq, isNull } from 'drizzle-orm';
import { db, closeDatabase, type DbExecutor } from '../index';
import {
  roles,
  permissions,
  rolePermissions,
  users,
  categories,
  productUnits,
  unitConversions,
  expenseCategories,
  businessSettings,
  customers,
} from '../schema/index';
import {
  SEED_PERMISSIONS,
  ROLE_PERMISSION_MAP,
  ROLE_DESCRIPTIONS,
  SEED_CATEGORIES,
  SEED_UNITS,
  SEED_GLOBAL_CONVERSIONS,
  SEED_EXPENSE_CATEGORIES,
} from './data';
import { SYSTEM_ROLES } from '../../config/constants';
import { hashPassword } from '../../utils/password';

export async function seedReferenceData(executor: DbExecutor = db): Promise<void> {
  // 1. Seed permissions
  for (const perm of SEED_PERMISSIONS) {
    await executor
      .insert(permissions)
      .values(perm)
      .onConflictDoUpdate({
        target: permissions.code,
        set: { name: perm.name, module: perm.module, description: perm.description },
      });
  }

  const allPermissions = await executor.select().from(permissions);
  const permByCode = new Map(allPermissions.map((p) => [p.code, p.id]));

  // 2. Seed roles and role_permissions
  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
    let [roleRow] = await executor
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1);

    if (!roleRow) {
      [roleRow] = await executor
        .insert(roles)
        .values({
          name: roleName,
          description: ROLE_DESCRIPTIONS[roleName] ?? null,
          isSystem: true,
        })
        .returning();
    }

    const existingRolePerms = await executor
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleRow.id));

    if (existingRolePerms.length === 0) {
      const mappings = permCodes
        .map((code) => permByCode.get(code))
        .filter((id): id is number => typeof id === 'number')
        .map((permissionId) => ({ roleId: roleRow.id, permissionId }));

      if (mappings.length > 0) {
        await executor.insert(rolePermissions).values(mappings).onConflictDoNothing();
      }
    }
  }

  // 3. Seed categories (7 parent groups + subcategories)
  for (let i = 0; i < SEED_CATEGORIES.length; i++) {
    const parentNode = SEED_CATEGORIES[i];
    let [parentRow] = await executor
      .select()
      .from(categories)
      .where(eq(categories.slug, parentNode.slug))
      .limit(1);

    if (!parentRow) {
      [parentRow] = await executor
        .insert(categories)
        .values({
          name: parentNode.name,
          slug: parentNode.slug,
          icon: parentNode.icon,
          description: parentNode.description,
          parentId: null,
          status: 'active',
          sortOrder: i + 1,
        })
        .returning();
    }

    for (let j = 0; j < parentNode.children.length; j++) {
      const child = parentNode.children[j];
      const [existingChild] = await executor
        .select()
        .from(categories)
        .where(eq(categories.slug, child.slug))
        .limit(1);

      if (!existingChild) {
        await executor.insert(categories).values({
          name: child.name,
          slug: child.slug,
          icon: parentNode.icon,
          description: child.description,
          parentId: parentRow.id,
          status: 'active',
          sortOrder: j + 1,
        });
      }
    }
  }

  // 4. Seed product units
  for (const unit of SEED_UNITS) {
    await executor
      .insert(productUnits)
      .values(unit)
      .onConflictDoNothing({ target: productUnits.abbreviation });
  }

  const allUnits = await executor.select().from(productUnits);
  const unitByAbbr = new Map(allUnits.map((u) => [u.abbreviation, u.id]));

  // 5. Seed global metric unit conversions
  for (const conv of SEED_GLOBAL_CONVERSIONS) {
    const fromId = unitByAbbr.get(conv.fromAbbr);
    const toId = unitByAbbr.get(conv.toAbbr);
    if (!fromId || !toId) continue;

    const [existingConv] = await executor
      .select()
      .from(unitConversions)
      .where(
        and(
          isNull(unitConversions.productId),
          eq(unitConversions.fromUnitId, fromId),
          eq(unitConversions.toUnitId, toId)
        )
      )
      .limit(1);

    if (!existingConv) {
      await executor.insert(unitConversions).values({
        productId: null,
        fromUnitId: fromId,
        toUnitId: toId,
        conversionFactor: conv.factor,
      });
    }
  }

  // 6. Seed expense categories
  for (const expCat of SEED_EXPENSE_CATEGORIES) {
    await executor
      .insert(expenseCategories)
      .values({ name: expCat.name, description: expCat.description, isSystem: true })
      .onConflictDoNothing({ target: expenseCategories.name });
  }

  // 7. Seed default business settings
  const [existingSettings] = await executor.select().from(businessSettings).limit(1);
  if (!existingSettings) {
    await executor.insert(businessSettings).values({
      businessName: 'Murad Shop',
      currency: 'ETB',
      dateFormat: 'YYYY-MM-DD',
      timezone: 'Africa/Addis_Ababa',
      taxEnabled: false,
      taxRate: '15.00',
      taxLabel: 'VAT',
      receiptHeader: 'Murad Shop Grocery & Essentials',
      receiptFooter: 'Thank you for shopping with Murad Shop!',
      showTaxOnReceipt: true,
      defaultLowStockThreshold: 10,
      allowNegativeStock: false,
      paymentMethods: ['Cash', 'Bank Transfer', 'Mobile Money'],
    });
  }

  // 8. Seed Walk-in Customer default record
  const [existingWalkIn] = await executor
    .select()
    .from(customers)
    .where(eq(customers.customerType, 'walk_in'))
    .limit(1);

  if (!existingWalkIn) {
    await executor.insert(customers).values({
      fullName: 'Walk-in Customer',
      customerType: 'walk_in',
      outstandingBalance: '0.00',
      isActive: true,
    });
  }
}

export async function seedAdminFromEnv(executor: DbExecutor = db): Promise<void> {
  const [adminRole] = await executor
    .select()
    .from(roles)
    .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR))
    .limit(1);

  if (!adminRole) {
    throw new Error('Administrator role not found. Run seedReferenceData first.');
  }

  const [existingAdmin] = await executor
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.roleId, adminRole.id))
    .limit(1);

  if (existingAdmin) {
    console.log(`Administrator user already exists (${existingAdmin.email}). Skipping admin creation.`);
    return;
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || 'System Administrator';

  if (!adminEmail || !adminPassword || adminPassword.includes('<')) {
    throw new Error(
      'Missing SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD in environment. Set real values in .env before running db:seed.'
    );
  }

  if (adminPassword.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const passwordHash = await hashPassword(adminPassword);
  await executor.insert(users).values({
    fullName: adminName,
    email: adminEmail,
    passwordHash,
    roleId: adminRole.id,
    isActive: true,
    canOverrideNegativeStock: true,
  });

  console.log(`Seeded initial Administrator account: ${adminEmail}`);
}

export async function runSeed(): Promise<void> {
  await db.transaction(async (tx) => {
    await seedReferenceData(tx);
    await seedAdminFromEnv(tx);
  });
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      console.log('Database seeded successfully.');
      await closeDatabase();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('Database seed failed:', error);
      await closeDatabase();
      process.exit(1);
    });
}
