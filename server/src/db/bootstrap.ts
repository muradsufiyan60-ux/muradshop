import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { configStatus, env } from '../config/env';
import { db, pool } from './index';
import { seedAdminFromEnv, seedReferenceData } from './seed/index';
import { hasJwtSecret, setRuntimeJwtSecret } from '../utils/jwt';

const BOOTSTRAP_LOCK_ID = 88421001;

let bootstrapCompleted = false;
let bootstrapPromise: Promise<void> | null = null;

function resolveMigrationsFolder(): string {
  const candidates = [
    path.resolve(__dirname, './migrations'),
    path.resolve(process.cwd(), 'server/src/db/migrations'),
    path.resolve(process.cwd(), 'src/db/migrations'),
    path.resolve(__dirname, '../../../server/src/db/migrations'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'meta/_journal.json'))) {
      return candidate;
    }
  }

  throw new Error(
    `Database migrations directory not found. Checked: ${candidates.join(', ')}`
  );
}

async function runBootstrap(): Promise<void> {
  if (!configStatus.isReady || !pool) {
    throw new Error(configStatus.reason || 'Database is not configured');
  }

  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [BOOTSTRAP_LOCK_ID]);

    if (!hasJwtSecret()) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS _app_runtime_config (
          config_key VARCHAR(120) PRIMARY KEY,
          config_value TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      const generatedSecret = crypto.randomBytes(48).toString('hex');
      await client.query(
        `
        INSERT INTO _app_runtime_config (config_key, config_value)
        VALUES ('jwt_secret', $1)
        ON CONFLICT (config_key) DO NOTHING;
        `,
        [generatedSecret]
      );
      const secretResult = await client.query<{ config_value: string }>(
        `SELECT config_value FROM _app_runtime_config WHERE config_key = 'jwt_secret' LIMIT 1;`
      );
      const storedSecret = secretResult.rows[0]?.config_value;
      if (!storedSecret || storedSecret.length < 16) {
        throw new Error('Failed to initialize runtime JWT secret');
      }
      setRuntimeJwtSecret(storedSecret);
    }

    const tableCheck = await client.query<{ users_table: string | null }>(
      `SELECT to_regclass('public.users') AS users_table;`
    );

    if (!tableCheck.rows[0]?.users_table) {
      const migrationsFolder = resolveMigrationsFolder();
      await migrate(db, { migrationsFolder });
    }

    const roleCountRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM roles;`
    );
    if (Number(roleCountRes.rows[0]?.cnt ?? '0') === 0) {
      await db.transaction(async (tx) => {
        await seedReferenceData(tx);
      });
    }

    const userCountRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM users;`
    );
    if (Number(userCountRes.rows[0]?.cnt ?? '0') === 0) {
      const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim();
      const adminPassword = process.env.SEED_ADMIN_PASSWORD;
      if (
        adminEmail &&
        adminPassword &&
        !adminEmail.includes('<') &&
        !adminPassword.includes('<') &&
        adminPassword.length >= 8
      ) {
        await db.transaction(async (tx) => {
          await seedAdminFromEnv(tx);
        });
      }
    }

    bootstrapCompleted = true;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [BOOTSTRAP_LOCK_ID]).catch(() => undefined);
    client.release();
  }
}

export async function ensureDatabaseReady(): Promise<void> {
  if (env.NODE_ENV === 'test') {
    return;
  }
  if (bootstrapCompleted) {
    return;
  }
  if (!bootstrapPromise) {
    bootstrapPromise = runBootstrap().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  await bootstrapPromise;
}

export async function hasAnyUsers(): Promise<boolean> {
  if (!pool) return false;
  const result = await pool.query<{ has_users: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM users) AS has_users;`
  );
  return Boolean(result.rows[0]?.has_users);
}
