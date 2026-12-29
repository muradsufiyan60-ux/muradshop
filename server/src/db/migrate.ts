import path from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, closeDatabase } from './index';

export async function runMigrations() {
  const migrationsFolder = path.resolve(__dirname, './migrations');
  await migrate(db, { migrationsFolder });
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log('Database migrations applied successfully.');
      await closeDatabase();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('Failed to apply database migrations:', error);
      await closeDatabase();
      process.exit(1);
    });
}
