import { Router, type Request, type Response, type NextFunction } from 'express';
import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index';
import { activityLogs, users } from '../../db/schema/index';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import { buildPaginationMeta, paginationQuerySchema } from '../../utils/pagination';

const logsQuerySchema = paginationQuerySchema.extend({
  module: z.string().trim().optional(),
  userId: z.coerce.number().int().positive().optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.ACTIVITY_LOGS_VIEW),
  validate({ query: logsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = req.query as unknown as z.infer<typeof logsQuerySchema>;
      const conditions = [];

      if (q.module && q.module !== 'all') conditions.push(eq(activityLogs.module, q.module));
      if (q.userId) conditions.push(eq(activityLogs.userId, q.userId));
      if (q.startDate) conditions.push(gte(activityLogs.createdAt, new Date(q.startDate)));
      if (q.endDate) {
        const end = new Date(q.endDate);
        end.setHours(23, 59, 59, 999);
        conditions.push(lte(activityLogs.createdAt, end));
      }
      if (q.search) {
        const pattern = `%${q.search}%`;
        conditions.push(
          or(
            ilike(activityLogs.action, pattern),
            ilike(activityLogs.entityLabel, pattern),
            ilike(users.fullName, pattern)
          )!
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const [{ total }] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(activityLogs)
        .leftJoin(users, eq(activityLogs.userId, users.id))
        .where(whereClause);

      const offset = (q.page - 1) * q.limit;

      const items = await db
        .select({
          id: activityLogs.id,
          userId: activityLogs.userId,
          userName: users.fullName,
          userEmail: users.email,
          action: activityLogs.action,
          module: activityLogs.module,
          entityType: activityLogs.entityType,
          entityId: activityLogs.entityId,
          entityLabel: activityLogs.entityLabel,
          details: activityLogs.details,
          ipAddress: activityLogs.ipAddress,
          createdAt: activityLogs.createdAt,
        })
        .from(activityLogs)
        .leftJoin(users, eq(activityLogs.userId, users.id))
        .where(whereClause)
        .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
        .limit(q.limit)
        .offset(offset);

      res.json({
        success: true,
        data: items,
        meta: buildPaginationMeta(q.page, q.limit, total),
      });
    } catch (error) {
      next(error);
    }
  }
);

export const activityLogsRoutes = router;
