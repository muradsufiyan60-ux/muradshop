import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { createApp } from '../src/app';
import { db, closeDatabase } from '../src/db/index';
import { runMigrations } from '../src/db/migrate';
import { seedReferenceData } from '../src/db/seed/index';
import { roles, users } from '../src/db/schema/index';
import { hashPassword } from '../src/utils/password';
import { SYSTEM_ROLES } from '../src/config/constants';

const app = createApp();
const agent = request.agent(app);

describe('Phase 2 — Categories, Units, Products, Stock, Batches & Dashboard', () => {
  let categoryId = 0;
  let reassignCategoryId = 0;
  let bottleUnitId = 0;
  let cartonUnitId = 0;
  let kgUnitId = 0;
  let productId = 0;

  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));

    const email = `inv.admin.${Date.now()}@test.local`;
    const password = 'InvTestPassword123!';
    await db.insert(users).values({
      fullName: 'Inventory Tester',
      email,
      passwordHash: await hashPassword(password),
      roleId: adminRole.id,
      isActive: true,
      canOverrideNegativeStock: false,
    });

    const loginRes = await agent.post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);

    const unitsRes = await agent.get('/api/units');
    expect(unitsRes.status).toBe(200);
    const units = unitsRes.body.data as Array<{ id: number; abbreviation: string }>;
    bottleUnitId = units.find((u) => u.abbreviation === 'btl')!.id;
    cartonUnitId = units.find((u) => u.abbreviation === 'ctn')!.id;
    kgUnitId = units.find((u) => u.abbreviation === 'kg')!.id;
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('creates categories, prevents deleting assigned category without reassignment, and allows delete after reassigning', async () => {
    const c1 = await agent.post('/api/categories').send({
      name: `Test Cat A ${Date.now()}`,
      description: 'Primary test category',
    });
    expect(c1.status).toBe(201);
    categoryId = c1.body.data.id;

    const c2 = await agent.post('/api/categories').send({
      name: `Test Cat B ${Date.now()}`,
      description: 'Reassignment category',
    });
    expect(c2.status).toBe(201);
    reassignCategoryId = c2.body.data.id;

    const prodRes = await agent.post('/api/products').send({
      name: 'Coca-Cola 330ml',
      sku: `COKE-${Date.now()}`,
      categoryId,
      baseUnitId: bottleUnitId,
      purchasePrice: 25,
      sellingPrice: 35,
      initialStock: 24,
      minStockLevel: 10,
      trackExpiration: true,
      initialExpirationDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    });
    expect(prodRes.status).toBe(201);
    productId = prodRes.body.data.id;
    expect(Number(prodRes.body.data.currentStock)).toBe(24);
    expect(prodRes.body.data.batches.length).toBe(1);
    expect(prodRes.body.data.movements.length).toBe(1);

    // Deleting assigned category without reassignment must fail 409
    const delFail = await agent.delete(`/api/categories/${categoryId}`);
    expect(delFail.status).toBe(409);

    // Deleting with reassignment moves the product and succeeds
    const delOk = await agent.delete(
      `/api/categories/${categoryId}?reassignToCategoryId=${reassignCategoryId}`
    );
    expect(delOk.status).toBe(200);

    const checkProd = await agent.get(`/api/products/${productId}`);
    expect(checkProd.body.data.categoryId).toBe(reassignCategoryId);
  });

  it('rejects undefined unit conversion on adjustment and supports defined conversion (1 Carton = 24 Bottles)', async () => {
    // Attempt stock addition in kg (not defined for Bottle product)
    const badAdj = await agent.post('/api/inventory/adjustments').send({
      productId,
      adjustmentType: 'addition',
      quantity: 2,
      unitId: kgUnitId,
      reason: 'Incompatible unit test',
    });
    expect(badAdj.status).toBe(400);

    // Define 1 Carton = 24 Bottles for this product
    const convRes = await agent.post('/api/units/conversions').send({
      productId,
      fromUnitId: cartonUnitId,
      toUnitId: bottleUnitId,
      conversionFactor: 24,
    });
    expect(convRes.status).toBe(201);

    // Add 2 Cartons (= 48 Bottles) -> total stock becomes 24 + 48 = 72
    const goodAdj = await agent.post('/api/inventory/adjustments').send({
      productId,
      adjustmentType: 'addition',
      quantity: 2,
      unitId: cartonUnitId,
      reason: 'Received 2 cartons',
    });
    expect(goodAdj.status).toBe(201);
    expect(Number(goodAdj.body.data.newStock)).toBe(72);

    // Negative stock prevention check (attempt to deduct 100 bottles when 72 available)
    const overDeduct = await agent.post('/api/inventory/adjustments').send({
      productId,
      adjustmentType: 'deduction',
      quantity: 100,
      reason: 'Should fail negative stock guard',
    });
    expect(overDeduct.status).toBe(400);
  });

  it('tracks expiration alerts and serves real dashboard queries', async () => {
    const batchSummary = await agent.get('/api/batches/summary');
    expect(batchSummary.status).toBe(200);
    expect(batchSummary.body.data.expiring7Count).toBeGreaterThanOrEqual(1);

    const dash = await agent.get('/api/dashboard?period=daily');
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalProducts).toBeGreaterThanOrEqual(1);
    expect(Number(dash.body.data.kpis.totalInventoryValue)).toBeGreaterThan(0);
    expect(dash.body.data.charts.trendSeries.length).toBeGreaterThanOrEqual(14);
    expect(dash.body.data.charts.monthlyRevenue.length).toBe(12);
    expect(dash.body.data.stockHealth.totalActiveSkus).toBeGreaterThanOrEqual(1);
  });
});
