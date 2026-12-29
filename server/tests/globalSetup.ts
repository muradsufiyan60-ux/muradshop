import path from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';

export default async function globalSetup() {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });

  const originalUrl = process.env.DATABASE_URL;
  if (!originalUrl) return;

  try {
    const parsed = new URL(originalUrl);
    const baseDbName = parsed.pathname.replace(/^\//, '');
    if (!baseDbName || baseDbName.endsWith('_test')) {
      return;
    }

    const testDbName = `${baseDbName}_test`;
    const adminUrl = new URL(originalUrl);
    adminUrl.pathname = '/postgres';

    const pool = new Pool({ connectionString: adminUrl.toString() });
    try {
      const existing = await pool.query(
        'SELECT 1 FROM pg_database WHERE datname = $1',
        [testDbName]
      );
      if (existing.rowCount === 0) {
        await pool.query(`CREATE DATABASE "${testDbName.replace(/"/g, '')}"`);
      }
      parsed.pathname = `/${testDbName}`;
      process.env.DATABASE_URL = parsed.toString();
    } finally {
      await pool.end();
    }
  } catch (error) {
    // Fallback to configured DATABASE_URL if creating an isolated test database is unavailable
    console.warn('Could not isolate test database, using configured DATABASE_URL:', error);
  }
}
