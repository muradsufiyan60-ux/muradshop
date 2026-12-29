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

describe('Phase 3 — Suppliers, Purchases, FEFO Sales, Customers & Returns', () => {
  let supplierId = 0;
  let customerId = 0;
  let productId = 0;
  let kgUnitId = 0;
  let purchaseId = 0;
  let purchaseItemId = 0;
  let saleId = 0;

  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));

    const email = `ops.admin.${Date.now()}@test.local`;
    const password = 'OpsTestPassword123!';
    await db.insert(users).values({
      fullName: 'Operations Tester',
      email,
      passwordHash: await hashPassword(password),
      roleId: adminRole.id,
      isActive: true,
      canOverrideNegativeStock: false,
    });

    const loginRes = await agent.post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);

    const unitsRes = await agent.get('/api/units');
    const units = unitsRes.body.data as Array<{ id: number; abbreviation: string }>;
    kgUnitId = units.find((u) => u.abbreviation === 'kg')!.id;

    const [riceCat] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, 'grains-rice'));

    const prodRes = await agent.post('/api/products').send({
      name: 'Ethiopian White Rice',
      sku: `RICE-OPS-${Date.now()}`,
      categoryId: riceCat.id,
      baseUnitId: kgUnitId,
      purchasePrice: 80,
      sellingPrice: 120,
      initialStock: 0,
      minStockLevel: 10,
      trackExpiration: true,
    });
    expect(prodRes.status).toBe(201);
    productId = prodRes.body.data.id;
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('creates supplier, purchase order without prematurely increasing stock, and receives partial deliveries into FEFO batches', async () => {
    const supRes = await agent.post('/api/suppliers').send({
      name: `Addis Grain Wholesalers ${Date.now()}`,
      contactPerson: 'Abebe Bekele',
      phone: '+251911223344',
    });
    expect(supRes.status).toBe(201);
    supplierId = supRes.body.data.id;

    // Create PO for 20 kg @ 80 ETB = 1600 ETB (ordered, paid 600 -> balanceDue 1000)
    const poRes = await agent.post('/api/purchases').send({
      supplierId,
      status: 'ordered',
      paidAmount: 600,
      paymentMethod: 'Bank Transfer',
      items: [
        {
          productId,
          unitId: kgUnitId,
          quantityOrdered: 20,
          unitPurchasePrice: 80,
        },
      ],
    });
    expect(poRes.status).toBe(201);
    purchaseId = poRes.body.data.id;
    purchaseItemId = poRes.body.data.items[0].id;
    expect(Number(poRes.body.data.balanceDue)).toBe(1000);

    // Stock must still be 0 before receiving!
    let prodCheck = await agent.get(`/api/products/${productId}`);
    expect(Number(prodCheck.body.data.currentStock)).toBe(0);

    // Receive partial delivery 1: 8 kg expiring in 5 days
    const expSoon = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const recv1 = await agent.post(`/api/purchases/${purchaseId}/receive`).send({
      items: [
        {
          purchaseItemId,
          quantityReceived: 8,
          batchNumber: `B-SOON-${Date.now()}`,
          expirationDate: expSoon,
        },
      ],
    });
    expect(recv1.status).toBe(200);
    expect(recv1.body.data.status).toBe('partially_received');

    // Receive partial delivery 2: 12 kg expiring in 60 days
    const expLater = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
    const recv2 = await agent.post(`/api/purchases/${purchaseId}/receive`).send({
      items: [
        {
          purchaseItemId,
          quantityReceived: 12,
          batchNumber: `B-LATER-${Date.now()}`,
          expirationDate: expLater,
        },
      ],
    });
    expect(recv2.status).toBe(200);
    expect(recv2.body.data.status).toBe('received');

    prodCheck = await agent.get(`/api/products/${productId}`);
    expect(Number(prodCheck.body.data.currentStock)).toBe(20);
    expect(prodCheck.body.data.batches.length).toBe(2);

    // Pay remaining 1000 balance to supplier
    const payRes = await agent.post(`/api/purchases/${purchaseId}/payments`).send({
      amount: 1000,
      paymentMethod: 'Cash',
    });
    expect(payRes.status).toBe(201);
    expect(Number(payRes.body.data.balanceDue)).toBe(0);
  });

  it('enforces FEFO deduction, prevents overselling, calculates gross profit accurately, and supports partial payment & returns', async () => {
    const custRes = await agent.post('/api/customers').send({
      fullName: 'Selam Supermarket',
      phone: '+251922334455',
      customerType: 'regular',
    });
    expect(custRes.status).toBe(201);
    customerId = custRes.body.data.id;

    // Attempt overselling 25 kg when only 20 kg exists -> must fail 400
    const badSale = await agent.post('/api/sales').send({
      customerId,
      paymentMethod: 'Cash',
      items: [{ productId, quantity: 25 }],
    });
    expect(badSale.status).toBe(400);

    // Sell 10 kg @ 120 ETB = 1200 ETB, paid 500 ETB (700 due), COGS = 10 * 80 = 800 -> grossProfit = 400
    const saleRes = await agent.post('/api/sales').send({
      customerId,
      paidAmount: 500,
      paymentMethod: 'Cash',
      items: [{ productId, quantity: 10, unitPrice: 120 }],
    });
    expect(saleRes.status).toBe(201);
    saleId = saleRes.body.data.id;
    expect(saleRes.body.data.status).toBe('partially_paid');
    expect(Number(saleRes.body.data.totalCost)).toBe(800);
    expect(Number(saleRes.body.data.grossProfit)).toBe(400);
    expect(Number(saleRes.body.data.balanceDue)).toBe(700);

    // Verify FEFO: earlier batch (8 kg) must be depleted, later batch (12 kg) must have 10 kg remaining
    const prodAfterSale = await agent.get(`/api/products/${productId}`);
    expect(Number(prodAfterSale.body.data.currentStock)).toBe(10);
    const batches = prodAfterSale.body.data.batches as Array<{
      batchNumber: string;
      quantityRemaining: string;
      status: string;
    }>;
    const soonBatch = batches.find((b) => b.batchNumber.startsWith('B-SOON'))!;
    const laterBatch = batches.find((b) => b.batchNumber.startsWith('B-LATER'))!;
    expect(Number(soonBatch.quantityRemaining)).toBe(0);
    expect(soonBatch.status).toBe('depleted');
    expect(Number(laterBatch.quantityRemaining)).toBe(10);

    // Customer pays 700 outstanding balance directly
    const custPay = await agent.post(`/api/customers/${customerId}/payments`).send({
      amount: 700,
      paymentMethod: 'Mobile Money',
    });
    expect(custPay.status).toBe(201);
    expect(Number(custPay.body.data.outstandingBalance)).toBe(0);

    // Return 2 kg from sale -> stock restores to 12 kg
    const saleDetail = await agent.get(`/api/sales/${saleId}`);
    const saleItemId = saleDetail.body.data.items[0].id;
    const retRes = await agent.post(`/api/sales/${saleId}/return`).send({
      reason: 'Customer returned unopened 2kg bag',
      items: [{ saleItemId, quantityReturned: 2 }],
    });
    expect(retRes.status).toBe(200);

    const prodAfterReturn = await agent.get(`/api/products/${productId}`);
    expect(Number(prodAfterReturn.body.data.currentStock)).toBe(12);
  });

  it('cancels a completed sale, restores stock and batches, and clears customer balance', async () => {
    const custRes = await agent.post('/api/customers').send({
      fullName: `Cancel Test Customer ${Date.now()}`,
      phone: '+251911887766',
      customerType: 'regular',
    });
    expect(custRes.status).toBe(201);
    const cid = custRes.body.data.id;

    const beforeProd = await agent.get(`/api/products/${productId}`);
    const stockBefore = Number(beforeProd.body.data.currentStock);

    const saleRes = await agent.post('/api/sales').send({
      customerId: cid,
      paidAmount: 100,
      paymentMethod: 'Cash',
      items: [{ productId, quantity: 3, unitPrice: 120 }],
    });
    expect(saleRes.status).toBe(201);
    const sid = saleRes.body.data.id;

    const afterCreateCust = await agent.get(`/api/customers/${cid}`);
    expect(Number(afterCreateCust.body.data.outstandingBalance)).toBe(260);

    const cancelRes = await agent.post(`/api/sales/${sid}/cancel`).send({
      reason: 'Customer changed order before pickup',
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');
    expect(Number(cancelRes.body.data.balanceDue)).toBe(0);

    const afterCancelProd = await agent.get(`/api/products/${productId}`);
    expect(Number(afterCancelProd.body.data.currentStock)).toBe(stockBefore);

    const afterCancelCust = await agent.get(`/api/customers/${cid}`);
    expect(Number(afterCancelCust.body.data.outstandingBalance)).toBe(0);
  });
});
