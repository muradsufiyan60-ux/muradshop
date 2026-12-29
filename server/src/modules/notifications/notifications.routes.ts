import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import * as notificationsService from './notifications.service';

const router = Router();
router.use(authenticate);

const idParam = z.object({ id: z.coerce.number().int().positive() });

router.get(
  '/',
  requirePermission(PERMISSIONS.NOTIFICATIONS_VIEW),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await notificationsService.listNotifications({
        unreadOnly: req.query.unreadOnly === 'true',
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
      });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/read',
  requirePermission(PERMISSIONS.NOTIFICATIONS_VIEW),
  validate({ params: idParam }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await notificationsService.markAsRead(Number(req.params.id));
      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/read-all',
  requirePermission(PERMISSIONS.NOTIFICATIONS_VIEW),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await notificationsService.markAllAsRead();
      res.json({ success: true, message: 'All notifications marked as read' });
    } catch (error) {
      next(error);
    }
  }
);

export const notificationsRoutes = router;
