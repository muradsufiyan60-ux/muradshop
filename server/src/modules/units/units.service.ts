import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index';
import { productUnits, unitConversions, products } from '../../db/schema/index';
import { NotFoundError } from '../../utils/errors';

export async function listUnits() {
  return db.select().from(productUnits).orderBy(asc(productUnits.unitType), asc(productUnits.name));
}

export async function createUnit(input: {
  name: string;
  abbreviation: string;
  unitType: string;
  isBaseUnit: boolean;
}) {
  const [unit] = await db.insert(productUnits).values(input).returning();
  return unit;
}

export async function listConversions(productId?: number) {
  const allUnits = await db.select().from(productUnits);
  const unitMap = new Map(allUnits.map((u) => [u.id, u]));

  const rows = await db
    .select({
      id: unitConversions.id,
      productId: unitConversions.productId,
      productName: products.name,
      fromUnitId: unitConversions.fromUnitId,
      toUnitId: unitConversions.toUnitId,
      conversionFactor: unitConversions.conversionFactor,
      createdAt: unitConversions.createdAt,
    })
    .from(unitConversions)
    .leftJoin(products, eq(unitConversions.productId, products.id))
    .where(productId ? eq(unitConversions.productId, productId) : undefined)
    .orderBy(asc(unitConversions.id));

  return rows.map((r) => ({
    ...r,
    fromUnit: unitMap.get(r.fromUnitId) ?? null,
    toUnit: unitMap.get(r.toUnitId) ?? null,
  }));
}

export async function createConversion(input: {
  productId?: number | null;
  fromUnitId: number;
  toUnitId: number;
  conversionFactor: number;
}) {
  const [fromUnit] = await db
    .select()
    .from(productUnits)
    .where(eq(productUnits.id, input.fromUnitId))
    .limit(1);
  const [toUnit] = await db
    .select()
    .from(productUnits)
    .where(eq(productUnits.id, input.toUnitId))
    .limit(1);

  if (!fromUnit || !toUnit) {
    throw new NotFoundError('One or both selected units do not exist');
  }

  if (input.productId) {
    const [prod] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);
    if (!prod) throw new NotFoundError('Product not found');
  }

  const [created] = await db
    .insert(unitConversions)
    .values({
      productId: input.productId ?? null,
      fromUnitId: input.fromUnitId,
      toUnitId: input.toUnitId,
      conversionFactor: input.conversionFactor.toFixed(6),
    })
    .returning();

  return created;
}

export async function deleteConversion(id: number) {
  const [deleted] = await db
    .delete(unitConversions)
    .where(eq(unitConversions.id, id))
    .returning();
  if (!deleted) {
    throw new NotFoundError('Unit conversion not found');
  }
}
