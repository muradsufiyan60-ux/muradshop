import { Pool, type PoolClient } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { configStatus, env } from '../config/env';
import * as schema from './schema/index';

function resolvePoolSsl(connectionString: string): { rejectUnauthorized: boolean } | false | undefined {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    const host = parsed.hostname.toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!isLocalHost) {
      return { rejectUnauthorized: false };
    }
  } catch {
    // Fallback to default pg SSL handling if URL parsing fails
  }
  return undefined;
}

const runtimeConnectionString =
  process.env.VERCEL && process.env.DATABASE_URL_POOLED?.trim()
    ? process.env.DATABASE_URL_POOLED.trim()
    : env.DATABASE_URL;

export const pool: Pool | null =
  configStatus.isReady && runtimeConnectionString
    ? new Pool({
        connectionString: runtimeConnectionString,
        ssl: resolvePoolSsl(runtimeConnectionString),
        max: process.env.VERCEL ? 5 : 20,
        idleTimeoutMillis: process.env.VERCEL ? 10000 : 30000,
        connectionTimeoutMillis: 5000,
      })
    : null;

export const db: NodePgDatabase<typeof schema> = (
  pool ? drizzle(pool, { schema }) : null
) as unknown as NodePgDatabase<typeof schema>;

export type Database = NodePgDatabase<typeof schema>;
export type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type DbExecutor = NodePgDatabase<typeof schema> | DbTransaction;

export async function checkDatabaseConnection(): Promise<boolean> {
  if (!pool) {
    throw new Error(configStatus.reason || 'Database pool is not initialized');
  }
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query('SELECT 1');
    return true;
  } finally {
    client?.release();
  }
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
  }
}
