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
const testPassword = 'TestPassword123!';
let adminEmail = '';
let cashierEmail = '';

describe('Phase 1 — Auth, RBAC, and Database Foundation', () => {
  beforeAll(async () => {
    await runMigrations();
    await seedReferenceData(db);

    const suffix = Date.now();
    adminEmail = `admin.${suffix}@test.local`;
    cashierEmail = `cashier.${suffix}@test.local`;

    const [adminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR));
    const [cashierRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, SYSTEM_ROLES.CASHIER));

    const pwHash = await hashPassword(testPassword);

    await db.insert(users).values([
      {
        fullName: 'Test Admin',
        email: adminEmail,
        passwordHash: pwHash,
        roleId: adminRole.id,
        isActive: true,
        canOverrideNegativeStock: true,
      },
      {
        fullName: 'Test Cashier',
        email: cashierEmail,
        passwordHash: pwHash,
        roleId: cashierRole.id,
        isActive: true,
        canOverrideNegativeStock: false,
      },
    ]);
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('returns healthy status with connected PostgreSQL', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
    expect(res.body.data.needsSetup).toBe(false);
  });

  it('rejects initial setup once users already exist and rejects invalid JSON cleanly', async () => {
    const setupRes = await request(app).post('/api/auth/setup-admin').send({
      fullName: 'Duplicate Admin',
      email: 'dup@test.local',
      password: 'Password123!',
    });
    expect(setupRes.status).toBe(403);

    const badJsonRes = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects unauthenticated requests to /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('rejects invalid credentials on login', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: adminEmail,
      password: 'WrongPassword1!',
    });
    expect(res.status).toBe(401);
  });

  it('logs in admin, preserves session cookie, updates profile, changes password, and invalidates old cookie', async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post('/api/auth/login').send({
      email: adminEmail,
      password: testPassword,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.email).toBe(adminEmail);
    expect(loginRes.body.data.user.roleName).toBe(SYSTEM_ROLES.ADMINISTRATOR);
    expect(loginRes.body.data.user.permissions.length).toBeGreaterThan(20);

    const oldCookie = loginRes.headers['set-cookie'];

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.fullName).toBe('Test Admin');

    const profileRes = await agent
      .patch('/api/auth/profile')
      .send({ fullName: 'Updated Admin Name', phone: '+251911000000' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.fullName).toBe('Updated Admin Name');

    const newPassword = 'NewPassword456!';
    const pwRes = await agent.post('/api/auth/change-password').send({
      currentPassword: testPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    expect(pwRes.status).toBe(200);

    // Old token must be rejected because tokenVersion incremented
    const staleRes = await request(app).get('/api/auth/me').set('Cookie', oldCookie);
    expect(staleRes.status).toBe(401);

    // New cookie in agent remains valid
    const freshMeRes = await agent.get('/api/auth/me');
    expect(freshMeRes.status).toBe(200);

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('assigns limited permissions to Cashier compared to Administrator', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: cashierEmail,
      password: testPassword,
    });
    expect(loginRes.status).toBe(200);
    const perms: string[] = loginRes.body.data.user.permissions;
    expect(perms).toContain('sales:create');
    expect(perms).not.toContain('users:manage');
    expect(perms).not.toContain('reports:financial');
  });
});
