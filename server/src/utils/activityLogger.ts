import { db, type DbExecutor } from '../db/index';
import { activityLogs } from '../db/schema/index';

export interface LogActivityInput {
  userId?: number | null;
  action: string;
  module: string;
  entityType?: string;
  entityId?: number;
  entityLabel?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function logActivity(
  input: LogActivityInput,
  executor: DbExecutor = db
): Promise<void> {
  await executor.insert(activityLogs).values({
    userId: input.userId ?? null,
    action: input.action,
    module: input.module,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    entityLabel: input.entityLabel ?? null,
    details: input.details ?? null,
    ipAddress: input.ipAddress ?? null,
  });
}
