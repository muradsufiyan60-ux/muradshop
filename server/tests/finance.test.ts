import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { createApp } from '../src/app';
import { db, closeDatabase } from '../src/db/index';
import { runMigrations } from '../src/db/migrate';
import { seedReferenceData } from '../src/db/seed/index';
import { categories, roles, users } from '../src/db/schema/index';
import { hashPassword } from '../src/utils/password';
import { SYSTEM_ROLES } from '../src/config/constants';

const app = createApp();
const agent = request.agent(app);

describe('Phase 4 — Expenses & Financial Reports (P&L)', () => {
  let expenseCategoryId = 0;
  let productId = 0;
  let kgUnitId = 0;

  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));

    const email = `fin.admin.${Date.now()}@test.local`;
    const password = 'FinTestPassword123!';
    await db.insert(users).values({
      fullName: 'Finance Tester',
      email,
      passwordHash: await hashPassword(password),
      roleId: adminRole.id,
      isActive: true,
    });

    const loginRes = await agent.post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);

    const expCats = await agent.get('/api/expenses/categories');
    expect(expCats.status).toBe(200);
    expenseCategoryId = expCats.body.data[0].id;

    const unitsRes = await agent.get('/api/units');
    kgUnitId = unitsRes.body.data.find((u: { abbreviation: string }) => u.abbreviation === 'kg').id;

    const [cat] = await db.select().from(categories).where(eq(categories.slug, 'grains-rice'));
    const prod = await agent.post('/api/products').send({
      name: 'Finance Test Flour',
      sku: `FIN-FLR-${Date.now()}`,
      categoryId: cat.id,
      baseUnitId: kgUnitId,
      purchasePrice: 50,
      sellingPrice: 90,
      initialStock: 100,
    });
    productId = prod.body.data.id;
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('records expenses and accurately separates Revenue, COGS, Gross Profit, Operating Expenses, and Net Operating Profit', async () => {
    const today = new Date().toISOString().slice(0, 10);

    // Sale of 10 kg @ 90 = 900 revenue, COGS = 500, Gross Profit = 400
    const saleRes = await agent.post('/api/sales').send({
      paymentMethod: 'Cash',
      items: [{ productId, quantity: 10, unitPrice: 90 }],
    });
    expect(saleRes.status).toBe(201);

    // Expense of 150
    const expRes = await agent.post('/api/expenses').send({
      expenseCategoryId,
      description: 'Store Electricity Bill',
      amount: 150,
      paymentMethod: 'Cash',
      expenseDate: today,
    });
    expect(expRes.status).toBe(201);

    const finRes = await agent.get(`/api/reports/financial?startDate=${today}&endDate=${today}`);
    expect(finRes.status).toBe(200);

    const st = finRes.body.data.statement;
    const revenue = Number(st.revenue);
    const cogs = Number(st.cogs);
    const grossProfit = Number(st.grossProfit);
    const opex = Number(st.operatingExpenses);
    const netProfit = Number(st.netOperatingProfit);

    // Verify fundamental accounting identities
    expect(grossProfit).toBeCloseTo(revenue - cogs, 2);
    expect(netProfit).toBeCloseTo(grossProfit - opex, 2);
    expect(opex).toBeGreaterThanOrEqual(150);

    const salesRep = await agent.get(`/api/reports/sales?startDate=${today}&endDate=${today}`);
    expect(salesRep.status).toBe(200);
    expect(salesRep.body.data.byProduct.length).toBeGreaterThanOrEqual(1);

    const invRep = await agent.get('/api/reports/inventory');
    expect(invRep.status).toBe(200);
    expect(Number(invRep.body.data.summary.totalCostValuation)).toBeGreaterThan(0);
  });
});
