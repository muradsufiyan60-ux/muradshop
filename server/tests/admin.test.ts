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
  let managerRoleId = 0;
  let cashierRoleId = 0;

  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));
    const [managerRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.MANAGER));
    const [cashierRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.CASHIER));
    managerRoleId = managerRole.id;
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

  it('allows Administrator to create Manager and Cashier (Cash Collector) accounts and sign them in', async () => {
    const suffix = Date.now();
    const managerEmail = `manager.${suffix}@test.local`;
    const collectorEmail = `collector.${suffix}@test.local`;

    const mgrCreate = await adminAgent.post('/api/users').send({
      fullName: 'Shop Manager',
      email: managerEmail,
      password: 'managerpass1',
      roleId: managerRoleId,
      isActive: true,
    });
    expect(mgrCreate.status).toBe(201);
    expect(mgrCreate.body.data.roleName).toBe(SYSTEM_ROLES.MANAGER);

    const colCreate = await adminAgent.post('/api/users').send({
      fullName: 'Cash Collector',
      email: collectorEmail,
      password: 'collector1',
      roleId: cashierRoleId,
      isActive: true,
    });
    expect(colCreate.status).toBe(201);
    expect(colCreate.body.data.roleName).toBe(SYSTEM_ROLES.CASHIER);

    const mgrLogin = await request(app).post('/api/auth/login').send({
      email: managerEmail,
      password: 'managerpass1',
    });
    expect(mgrLogin.status).toBe(200);
    expect(mgrLogin.body.data.user.roleName).toBe(SYSTEM_ROLES.MANAGER);

    const colLogin = await request(app).post('/api/auth/login').send({
      email: collectorEmail,
      password: 'collector1',
    });
    expect(colLogin.status).toBe(200);
    expect(colLogin.body.data.user.roleName).toBe(SYSTEM_ROLES.CASHIER);
    expect(colLogin.body.data.user.permissions).toContain('customers:payments');

    // Admin updates collector email & resets password
    const updatedCollectorEmail = `collector.updated.${suffix}@test.local`;
    const patchRes = await adminAgent.patch(`/api/users/${colCreate.body.data.id}`).send({
      email: updatedCollectorEmail,
      password: 'newcollector2',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.email).toBe(updatedCollectorEmail);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: collectorEmail,
      password: 'collector1',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: updatedCollectorEmail,
      password: 'newcollector2',
    });
    expect(newLogin.status).toBe(200);
  });
});
