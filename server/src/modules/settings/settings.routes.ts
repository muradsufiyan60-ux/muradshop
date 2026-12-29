import { Router, type Request, type Response, type NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index';
import { businessSettings } from '../../db/schema/index';
import { authenticate } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../../config/constants';
import { logActivity } from '../../utils/activityLogger';

const updateSettingsSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  businessLogoUrl: z.string().trim().max(2000).optional().nullable(),
  businessAddress: z.string().trim().max(500).optional().nullable(),
  businessPhone: z.string().trim().max(64).optional().nullable(),
  currency: z.string().trim().min(1).max(16),
  dateFormat: z.string().trim().min(4).max(32),
  timezone: z.string().trim().min(2).max(64),
  taxEnabled: z.boolean(),
  taxRate: z.coerce.number().min(0).max(100),
  taxLabel: z.string().trim().min(1).max(32),
  receiptHeader: z.string().trim().max(500).optional().nullable(),
  receiptFooter: z.string().trim().max(500).optional().nullable(),
  showTaxOnReceipt: z.boolean(),
  defaultLowStockThreshold: z.coerce.number().int().min(0).max(100000),
  allowNegativeStock: z.boolean(),
  paymentMethods: z.array(z.string().trim().min(1).max(48)).min(1),
});

const router = Router();
router.use(authenticate);

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    let [settings] = await db.select().from(businessSettings).limit(1);
    if (!settings) {
      [settings] = await db.insert(businessSettings).values({}).returning();
    }
    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
});

router.put(
  '/',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validate({ body: updateSettingsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as z.infer<typeof updateSettingsSchema>;
      let [existing] = await db.select().from(businessSettings).limit(1);
      if (!existing) {
        [existing] = await db.insert(businessSettings).values({}).returning();
      }

      const [updated] = await db
        .update(businessSettings)
        .set({
          businessName: body.businessName,
          businessLogoUrl: body.businessLogoUrl ?? null,
          businessAddress: body.businessAddress ?? null,
          businessPhone: body.businessPhone ?? null,
          currency: body.currency,
          dateFormat: body.dateFormat,
          timezone: body.timezone,
          taxEnabled: body.taxEnabled,
          taxRate: body.taxRate.toFixed(2),
          taxLabel: body.taxLabel,
          receiptHeader: body.receiptHeader ?? null,
          receiptFooter: body.receiptFooter ?? null,
          showTaxOnReceipt: body.showTaxOnReceipt,
          defaultLowStockThreshold: body.defaultLowStockThreshold,
          allowNegativeStock: body.allowNegativeStock,
          paymentMethods: body.paymentMethods,
          updatedAt: new Date(),
        })
        .where(eq(businessSettings.id, existing.id))
        .returning();

      await logActivity({
        userId: req.user!.id,
        action: 'SETTINGS_UPDATED',
        module: 'settings',
        entityType: 'business_settings',
        entityId: updated.id,
        entityLabel: updated.businessName,
        ipAddress: req.ip,
      });

      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
);

export const settingsRoutes = router;
