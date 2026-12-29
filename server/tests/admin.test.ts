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
const adminAgent = request.agent(app);
const cashierAgent = request.agent(app);

describe('Phase 5 — Users, RBAC Enforcement, Notifications, Activity Logs & Settings', () => {
  let cashierRoleId = 0;

  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));
    const [cashierRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.CASHIER));
    cashierRoleId = cashierRole.id;

    const pw = 'AdminTestPass123!';
    const adminEmail = `p5.admin.${Date.now()}@test.local`;
    const cashierEmail = `p5.cashier.${Date.now()}@test.local`;

    await db.insert(users).values([
      {
        fullName: 'Phase5 Admin',
        email: adminEmail,
        passwordHash: await hashPassword(pw),
        roleId: adminRole.id,
        isActive: true,
      },
      {
        fullName: 'Phase5 Cashier',
        email: cashierEmail,
        passwordHash: await hashPassword(pw),
        roleId: cashierRole.id,
        isActive: true,
      },
    ]);

    expect((await adminAgent.post('/api/auth/login').send({ email: adminEmail, password: pw })).status).toBe(200);
    expect((await cashierAgent.post('/api/auth/login').send({ email: cashierEmail, password: pw })).status).toBe(200);
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('enforces backend RBAC by blocking Cashier from admin/financial/expense endpoints', async () => {
    expect((await cashierAgent.get('/api/users')).status).toBe(403);
    expect((await cashierAgent.put('/api/settings').send({})).status).toBe(403);
    expect((await cashierAgent.get('/api/reports/financial')).status).toBe(403);
    expect((await cashierAgent.get('/api/expenses')).status).toBe(403);
    expect((await cashierAgent.get('/api/activity-logs')).status).toBe(403);
  });

  it('creates/updates staff users, manages notifications, updates settings, and records activity logs', async () => {
    const staffEmail = `staff.${Date.now()}@test.local`;
    const createUser = await adminAgent.post('/api/users').send({
      fullName: 'Storekeeper User',
      email: staffEmail,
      password: 'StaffPassword123!',
      roleId: cashierRoleId,
      isActive: true,
    });
    expect(createUser.status).toBe(201);
    const createdUserId = createUser.body.data.id;

    const deactivate = await adminAgent
      .patch(`/api/users/${createdUserId}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.isActive).toBe(false);

    // Sync and read notifications
    const notifRes = await adminAgent.get('/api/notifications');
    expect(notifRes.status).toBe(200);
    expect(Array.isArray(notifRes.body.data.items)).toBe(true);

    // Settings read & update
    const getSet = await adminAgent.get('/api/settings');
    expect(getSet.status).toBe(200);
    expect(getSet.body.data.currency).toBe('ETB');
    expect(getSet.body.data.timezone).toBe('Africa/Addis_Ababa');

    const updSet = await adminAgent.put('/api/settings').send({
      ...getSet.body.data,
      taxRate: Number(getSet.body.data.taxRate),
      businessName: 'Murad Shop Flagship',
    });
    expect(updSet.status).toBe(200);
    expect(updSet.body.data.businessName).toBe('Murad Shop Flagship');

    // Restore original businessName
    await adminAgent.put('/api/settings').send({
      ...updSet.body.data,
      taxRate: Number(updSet.body.data.taxRate),
      businessName: 'Murad Shop',
    });

    // Activity logs must capture our actions
    const logs = await adminAgent.get('/api/activity-logs?limit=20');
    expect(logs.status).toBe(200);
    expect(logs.body.data.length).toBeGreaterThan(0);
  });
});
