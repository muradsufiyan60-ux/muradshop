import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/index';
import {
  categories,
  productUnits,
  products,
  stockBatches,
  stockMovements,
  suppliers,
  unitConversions,
} from '../../db/schema/index';
import { ConflictError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta } from '../../utils/pagination';
import { logActivity } from '../../utils/activityLogger';
import { generateDocumentCode } from '../../utils/sequence';
import type { z } from 'zod';
import type {
  createProductSchema,
  productQuerySchema,
  updateProductSchema,
} from './products.schema';

type CreateProductInput = z.infer<typeof createProductSchema>;
type UpdateProductInput = z.infer<typeof updateProductSchema>;
type ProductQueryInput = z.infer<typeof productQuerySchema>;

export async function listProducts(query: ProductQueryInput) {
  const conditions = [];

  if (query.status !== 'all') {
    conditions.push(eq(products.status, query.status));
  }

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(products.name, pattern),
        ilike(products.sku, pattern),
        ilike(products.barcode, pattern)
      )
    );
  }

  if (query.categoryId) {
    const childCats = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.parentId, query.categoryId));
    const catIds = [query.categoryId, ...childCats.map((c) => c.id)];
    conditions.push(inArray(products.categoryId, catIds));
  }

  if (query.supplierId) {
    conditions.push(eq(products.supplierId, query.supplierId));
  }

  if (query.stockStatus === 'out_of_stock') {
    conditions.push(sql`${products.currentStock} <= 0`);
  } else if (query.stockStatus === 'low_stock') {
    conditions.push(
      sql`${products.currentStock} > 0 AND ${products.currentStock} <= ${products.minStockLevel}`
    );
  } else if (query.stockStatus === 'in_stock') {
    conditions.push(sql`${products.currentStock} > ${products.minStockLevel}`);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const sortColumnMap = {
    name: products.name,
    sellingPrice: products.sellingPrice,
    purchasePrice: products.purchasePrice,
    currentStock: products.currentStock,
    createdAt: products.createdAt,
  } as const;
  const sortCol = sortColumnMap[query.sortBy] ?? products.createdAt;
  const orderFn = query.sortOrder === 'asc' ? asc : desc;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(products)
    .where(whereClause);

  const offset = (query.page - 1) * query.limit;

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      barcode: products.barcode,
      imageUrl: products.imageUrl,
      description: products.description,
      categoryId: products.categoryId,
      categoryName: categories.name,
      supplierId: products.supplierId,
      supplierName: suppliers.name,
      baseUnitId: products.baseUnitId,
      baseUnitName: productUnits.name,
      baseUnitAbbr: productUnits.abbreviation,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      trackExpiration: products.trackExpiration,
      status: products.status,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(whereClause)
    .orderBy(orderFn(sortCol), asc(products.id))
    .limit(query.limit)
    .offset(offset);

  return {
    items: rows,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getProductById(id: number) {
  const [product] = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      barcode: products.barcode,
      imageUrl: products.imageUrl,
      description: products.description,
      categoryId: products.categoryId,
      categoryName: categories.name,
      supplierId: products.supplierId,
      supplierName: suppliers.name,
      baseUnitId: products.baseUnitId,
      baseUnitName: productUnits.name,
      baseUnitAbbr: productUnits.abbreviation,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      trackExpiration: products.trackExpiration,
      status: products.status,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(eq(products.id, id))
    .limit(1);

  if (!product) {
    throw new NotFoundError('Product not found');
  }

  const conversions = await db
    .select({
      id: unitConversions.id,
      fromUnitId: unitConversions.fromUnitId,
      toUnitId: unitConversions.toUnitId,
      conversionFactor: unitConversions.conversionFactor,
    })
    .from(unitConversions)
    .where(eq(unitConversions.productId, id));

  const batches = await db
    .select()
    .from(stockBatches)
    .where(eq(stockBatches.productId, id))
    .orderBy(asc(stockBatches.expirationDate), desc(stockBatches.createdAt))
    .limit(20);

  const movements = await db
    .select()
    .from(stockMovements)
    .where(eq(stockMovements.productId, id))
    .orderBy(desc(stockMovements.createdAt))
    .limit(20);

  return {
    ...product,
    conversions,
    batches,
    movements,
  };
}

export async function createProduct(
  input: CreateProductInput,
  userId: number,
  ipAddress?: string
) {
  const [cat] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, input.categoryId))
    .limit(1);
  if (!cat) throw new NotFoundError('Selected category not found');

  const [unit] = await db
    .select({ id: productUnits.id })
    .from(productUnits)
    .where(eq(productUnits.id, input.baseUnitId))
    .limit(1);
  if (!unit) throw new NotFoundError('Selected base unit not found');

  if (input.supplierId) {
    const [sup] = await db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(eq(suppliers.id, input.supplierId))
      .limit(1);
    if (!sup) throw new NotFoundError('Selected supplier not found');
  }

  const created = await db.transaction(async (tx) => {
    const openingQty = Number(input.initialStock || 0).toFixed(3);

    const [product] = await tx
      .insert(products)
      .values({
        name: input.name,
        sku: input.sku,
        barcode: input.barcode ?? null,
        imageUrl: input.imageUrl ?? null,
        description: input.description ?? null,
        categoryId: input.categoryId,
        supplierId: input.supplierId ?? null,
        baseUnitId: input.baseUnitId,
        purchasePrice: input.purchasePrice.toFixed(2),
        sellingPrice: input.sellingPrice.toFixed(2),
        currentStock: openingQty,
        minStockLevel: input.minStockLevel.toFixed(3),
        trackExpiration: input.trackExpiration,
        status: input.status,
      })
      .returning();

    if (input.initialStock > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const batchNo = input.initialBatchNumber?.trim() || generateDocumentCode('INIT');

      const [batch] = await tx
        .insert(stockBatches)
        .values({
          batchNumber: batchNo,
          productId: product.id,
          supplierId: input.supplierId ?? null,
          quantityReceived: openingQty,
          quantityRemaining: openingQty,
          unitCost: input.purchasePrice.toFixed(2),
          purchaseDate: today,
          expirationDate: input.trackExpiration && input.initialExpirationDate ? input.initialExpirationDate : null,
          status: 'active',
        })
        .returning();

      await tx.insert(stockMovements).values({
        productId: product.id,
        batchId: batch.id,
        movementType: 'initial_stock',
        quantity: openingQty,
        previousStock: '0.000',
        newStock: openingQty,
        referenceType: 'product',
        referenceId: product.id,
        referenceCode: product.sku,
        userId,
        reason: 'Initial opening stock on product creation',
      });
    }

    await logActivity(
      {
        userId,
        action: 'PRODUCT_CREATED',
        module: 'products',
        entityType: 'product',
        entityId: product.id,
        entityLabel: `${product.name} (${product.sku})`,
        ipAddress,
      },
      tx
    );

    return product;
  });

  return getProductById(created.id);
}

export async function updateProduct(
  id: number,
  input: UpdateProductInput,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Product not found');

  if (input.categoryId) {
    const [cat] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, input.categoryId))
      .limit(1);
    if (!cat) throw new NotFoundError('Selected category not found');
  }

  if (input.baseUnitId) {
    const [unit] = await db
      .select({ id: productUnits.id })
      .from(productUnits)
      .where(eq(productUnits.id, input.baseUnitId))
      .limit(1);
    if (!unit) throw new NotFoundError('Selected base unit not found');
  }

  if (input.supplierId) {
    const [sup] = await db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(eq(suppliers.id, input.supplierId))
      .limit(1);
    if (!sup) throw new NotFoundError('Selected supplier not found');
  }

  await db
    .update(products)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.sku !== undefined ? { sku: input.sku } : {}),
      ...(input.barcode !== undefined ? { barcode: input.barcode } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.supplierId !== undefined ? { supplierId: input.supplierId } : {}),
      ...(input.baseUnitId !== undefined ? { baseUnitId: input.baseUnitId } : {}),
      ...(input.purchasePrice !== undefined
        ? { purchasePrice: input.purchasePrice.toFixed(2) }
        : {}),
      ...(input.sellingPrice !== undefined
        ? { sellingPrice: input.sellingPrice.toFixed(2) }
        : {}),
      ...(input.minStockLevel !== undefined
        ? { minStockLevel: input.minStockLevel.toFixed(3) }
        : {}),
      ...(input.trackExpiration !== undefined ? { trackExpiration: input.trackExpiration } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(products.id, id));

  await logActivity({
    userId,
    action: input.status === 'archived' ? 'PRODUCT_ARCHIVED' : 'PRODUCT_UPDATED',
    module: 'products',
    entityType: 'product',
    entityId: id,
    entityLabel: input.name ?? existing.name,
    ipAddress,
  });

  return getProductById(id);
}

export async function deleteOrArchiveProduct(
  id: number,
  hardDelete: boolean,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!existing) throw new NotFoundError('Product not found');

  if (!hardDelete) {
    await db
      .update(products)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(products.id, id));

    await logActivity({
      userId,
      action: 'PRODUCT_ARCHIVED',
      module: 'products',
      entityType: 'product',
      entityId: id,
      entityLabel: existing.name,
      ipAddress,
    });
    return { mode: 'archived' };
  }

  try {
    await db.delete(products).where(eq(products.id, id));
    await logActivity({
      userId,
      action: 'PRODUCT_DELETED',
      module: 'products',
      entityType: 'product',
      entityId: id,
      entityLabel: existing.name,
      ipAddress,
    });
    return { mode: 'deleted' };
  } catch {
    throw new ConflictError(
      'This product has transaction or stock history and cannot be permanently deleted. Archive it instead.'
    );
  }
}

export async function importProducts(
  items: CreateProductInput[],
  userId: number,
  ipAddress?: string
) {
  const importedIds: number[] = [];

  await db.transaction(async (tx) => {
    for (const item of items) {
      const openingQty = Number(item.initialStock || 0).toFixed(3);
      const [product] = await tx
        .insert(products)
        .values({
          name: item.name,
          sku: item.sku,
          barcode: item.barcode ?? null,
          imageUrl: item.imageUrl ?? null,
          description: item.description ?? null,
          categoryId: item.categoryId,
          supplierId: item.supplierId ?? null,
          baseUnitId: item.baseUnitId,
          purchasePrice: item.purchasePrice.toFixed(2),
          sellingPrice: item.sellingPrice.toFixed(2),
          currentStock: openingQty,
          minStockLevel: item.minStockLevel.toFixed(3),
          trackExpiration: item.trackExpiration,
          status: item.status,
        })
        .returning();

      if (item.initialStock > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const [batch] = await tx
          .insert(stockBatches)
          .values({
            batchNumber: item.initialBatchNumber?.trim() || generateDocumentCode('IMP'),
            productId: product.id,
            supplierId: item.supplierId ?? null,
            quantityReceived: openingQty,
            quantityRemaining: openingQty,
            unitCost: item.purchasePrice.toFixed(2),
            purchaseDate: today,
            expirationDate: item.trackExpiration && item.initialExpirationDate ? item.initialExpirationDate : null,
            status: 'active',
          })
          .returning();

        await tx.insert(stockMovements).values({
          productId: product.id,
          batchId: batch.id,
          movementType: 'initial_stock',
          quantity: openingQty,
          previousStock: '0.000',
          newStock: openingQty,
          referenceType: 'product_import',
          referenceId: product.id,
          referenceCode: product.sku,
          userId,
          reason: 'Opening stock via bulk import',
        });
      }

      importedIds.push(product.id);
    }

    await logActivity(
      {
        userId,
        action: 'PRODUCTS_IMPORTED',
        module: 'products',
        entityType: 'product',
        entityLabel: `${importedIds.length} products`,
        details: { count: importedIds.length },
        ipAddress,
      },
      tx
    );
  });

  return { importedCount: importedIds.length };
}

export async function exportAllProducts() {
  return db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      barcode: products.barcode,
      categoryName: categories.name,
      supplierName: suppliers.name,
      baseUnit: productUnits.abbreviation,
      purchasePrice: products.purchasePrice,
      sellingPrice: products.sellingPrice,
      currentStock: products.currentStock,
      minStockLevel: products.minStockLevel,
      trackExpiration: products.trackExpiration,
      status: products.status,
      createdAt: products.createdAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(productUnits, eq(products.baseUnitId, productUnits.id))
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .orderBy(asc(products.name));
}
