import { and, eq, isNull } from 'drizzle-orm';
import type { DbExecutor } from '../db/index';
import { unitConversions } from '../db/schema/index';
import { BadRequestError } from './errors';

/**
 * Resolves the multiplier to convert 1 unit of `fromUnitId` into `baseUnitId`.
 * Rejects unconfigured unit pairs so incompatible units are never treated as interchangeable.
 */
export async function resolveUnitMultiplier(
  executor: DbExecutor,
  productId: number,
  fromUnitId: number,
  baseUnitId: number
): Promise<string> {
  if (fromUnitId === baseUnitId) {
    return '1.000000';
  }

  // 1. Direct product-specific conversion (fromUnit -> baseUnit)
  const [directProduct] = await executor
    .select({ factor: unitConversions.conversionFactor })
    .from(unitConversions)
    .where(
      and(
        eq(unitConversions.productId, productId),
        eq(unitConversions.fromUnitId, fromUnitId),
        eq(unitConversions.toUnitId, baseUnitId)
      )
    )
    .limit(1);

  if (directProduct) {
    return directProduct.factor;
  }

  // 2. Inverse product-specific conversion (baseUnit -> fromUnit)
  const [inverseProduct] = await executor
    .select({ factor: unitConversions.conversionFactor })
    .from(unitConversions)
    .where(
      and(
        eq(unitConversions.productId, productId),
        eq(unitConversions.fromUnitId, baseUnitId),
        eq(unitConversions.toUnitId, fromUnitId)
      )
    )
    .limit(1);

  if (inverseProduct) {
    const val = Number.parseFloat(inverseProduct.factor);
    if (val > 0) return (1 / val).toFixed(6);
  }

  // 3. Direct global conversion (e.g. kg -> g)
  const [directGlobal] = await executor
    .select({ factor: unitConversions.conversionFactor })
    .from(unitConversions)
    .where(
      and(
        isNull(unitConversions.productId),
        eq(unitConversions.fromUnitId, fromUnitId),
        eq(unitConversions.toUnitId, baseUnitId)
      )
    )
    .limit(1);

  if (directGlobal) {
    return directGlobal.factor;
  }

  // 4. Inverse global conversion
  const [inverseGlobal] = await executor
    .select({ factor: unitConversions.conversionFactor })
    .from(unitConversions)
    .where(
      and(
        isNull(unitConversions.productId),
        eq(unitConversions.fromUnitId, baseUnitId),
        eq(unitConversions.toUnitId, fromUnitId)
      )
    )
    .limit(1);

  if (inverseGlobal) {
    const val = Number.parseFloat(inverseGlobal.factor);
    if (val > 0) return (1 / val).toFixed(6);
  }

  throw new BadRequestError(
    'No unit conversion is defined between the selected unit and the product base unit.'
  );
}
