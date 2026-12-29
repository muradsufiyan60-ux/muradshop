import type { ProductUnitDTO, UnitConversionDTO } from '@/services/inventoryService';

export interface CompatibleUnitOption {
  unit: ProductUnitDTO;
  multiplierToBase: number;
}

/**
 * Returns only units with a valid direct/inverse product or global conversion to `baseUnitId`,
 * matching server-side `resolveUnitMultiplier`.
 */
export function getCompatibleUnits(
  productId: number | null | undefined,
  baseUnitId: number | null | undefined,
  allUnits: ProductUnitDTO[],
  conversions: UnitConversionDTO[]
): CompatibleUnitOption[] {
  if (!baseUnitId) return [];

  const result: CompatibleUnitOption[] = [];
  const baseUnit = allUnits.find((u) => u.id === baseUnitId);
  if (baseUnit) {
    result.push({ unit: baseUnit, multiplierToBase: 1 });
  }

  for (const unit of allUnits) {
    if (unit.id === baseUnitId) continue;

    const multiplier = findMultiplier(productId ?? null, unit.id, baseUnitId, conversions);
    if (multiplier !== null) {
      result.push({ unit, multiplierToBase: multiplier });
    }
  }

  return result;
}

export function findMultiplier(
  productId: number | null,
  fromUnitId: number,
  baseUnitId: number,
  conversions: UnitConversionDTO[]
): number | null {
  if (fromUnitId === baseUnitId) return 1;

  if (productId) {
    const directProd = conversions.find(
      (c) => c.productId === productId && c.fromUnitId === fromUnitId && c.toUnitId === baseUnitId
    );
    if (directProd) return Number.parseFloat(directProd.conversionFactor);

    const invProd = conversions.find(
      (c) => c.productId === productId && c.fromUnitId === baseUnitId && c.toUnitId === fromUnitId
    );
    if (invProd) {
      const f = Number.parseFloat(invProd.conversionFactor);
      if (f > 0) return 1 / f;
    }
  }

  const directGlobal = conversions.find(
    (c) => c.productId === null && c.fromUnitId === fromUnitId && c.toUnitId === baseUnitId
  );
  if (directGlobal) return Number.parseFloat(directGlobal.conversionFactor);

  const invGlobal = conversions.find(
    (c) => c.productId === null && c.fromUnitId === baseUnitId && c.toUnitId === fromUnitId
  );
  if (invGlobal) {
    const f = Number.parseFloat(invGlobal.conversionFactor);
    if (f > 0) return 1 / f;
  }

  return null;
}
