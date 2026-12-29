import { describe, it, expect, beforeEach } from 'vitest';
import { handleDemoRequest } from '../demoApi';

describe('demoApi multi-user Admin, Manager, and Cashier (Cash Collector) flow', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, String(value));
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => {
          store.clear();
        },
      },
    });
  });

  it('allows Admin sign in, creating Manager and Cash Collector accounts, and signing in as them', async () => {
    const adminRes = await handleDemoRequest<{ user: { roleName: string; email: string } }>(
      '/auth/login',
      'POST',
      { email: 'admin@muradshop.demo', password: 'DemoAdmin123!' }
    );
    expect(adminRes.data.user.roleName).toBe('Administrator');

    const rolesRes = await handleDemoRequest<{ roles: Array<{ id: number; name: string }> }>(
      '/users/roles',
      'GET'
    );
    const managerRole = rolesRes.data.roles.find((r) => r.name === 'Manager')!;
    const cashierRole = rolesRes.data.roles.find((r) => r.name === 'Cashier')!;

    await handleDemoRequest('/users', 'POST', {
      fullName: 'Store Manager',
      email: 'manager@muradshop.com',
      password: 'manager123',
      roleId: managerRole.id,
      isActive: true,
    });

    await handleDemoRequest('/users', 'POST', {
      fullName: 'Cash Collector',
      email: 'collector@muradshop.com',
      password: 'collector123',
      roleId: cashierRole.id,
      isActive: true,
    });

    await expect(
      handleDemoRequest('/auth/login', 'POST', {
        email: 'collector@muradshop.com',
        password: 'wrongpassword',
      })
    ).rejects.toThrow('Invalid email or password');

    const collectorLogin = await handleDemoRequest<{
      user: { roleName: string; permissions: string[] };
    }>('/auth/login', 'POST', {
      email: 'collector@muradshop.com',
      password: 'collector123',
    });
    expect(collectorLogin.data.user.roleName).toBe('Cashier');
    expect(collectorLogin.data.user.permissions).toContain('customers:payments');
    expect(collectorLogin.data.user.permissions).not.toContain('users:manage');

    const managerLogin = await handleDemoRequest<{
      user: { roleName: string; permissions: string[] };
    }>('/auth/login', 'POST', {
      email: 'manager@muradshop.com',
      password: 'manager123',
    });
    expect(managerLogin.data.user.roleName).toBe('Manager');
    expect(managerLogin.data.user.permissions).toContain('expenses:manage');
  });
});
