import { asc, eq, ilike, and, sql, inArray } from 'drizzle-orm';
import { db } from '../../db/index';
import { categories, products } from '../../db/schema/index';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/activityLogger';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function ensureUniqueSlug(baseName: string, excludeId?: number): Promise<string> {
  const baseSlug = slugify(baseName) || 'category';
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const [existing] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, candidate))
      .limit(1);

    if (!existing || existing.id === excludeId) {
      return candidate;
    }
    counter += 1;
    candidate = `${baseSlug}-${counter}`;
  }
}

export async function listCategories(filters: { status: 'active' | 'archived' | 'all'; search?: string }) {
  const conditions = [];
  if (filters.status !== 'all') {
    conditions.push(eq(categories.status, filters.status));
  }
  if (filters.search) {
    conditions.push(ilike(categories.name, `%${filters.search}%`));
  }

  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      icon: categories.icon,
      imageUrl: categories.imageUrl,
      parentId: categories.parentId,
      status: categories.status,
      sortOrder: categories.sortOrder,
      createdAt: categories.createdAt,
      updatedAt: categories.updatedAt,
    })
    .from(categories)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  const counts = await db
    .select({
      categoryId: products.categoryId,
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .where(sql`${products.status} != 'archived'`)
    .groupBy(products.categoryId);

  const countMap = new Map(counts.map((c) => [c.categoryId, c.count]));
  const byParent = new Map<number, number[]>();
  for (const row of rows) {
    if (row.parentId !== null) {
      const list = byParent.get(row.parentId) ?? [];
      list.push(row.id);
      byParent.set(row.parentId, list);
    }
  }

  const rowMap = new Map(rows.map((r) => [r.id, r]));

  return rows.map((row) => {
    const directProductCount = countMap.get(row.id) ?? 0;
    const childIds = byParent.get(row.id) ?? [];
    const childProductCount = childIds.reduce((sum, cid) => sum + (countMap.get(cid) ?? 0), 0);
    return {
      ...row,
      parentName: row.parentId ? rowMap.get(row.parentId)?.name ?? null : null,
      directProductCount,
      productCount: directProductCount + childProductCount,
      childCount: childIds.length,
    };
  });
}

export async function createCategory(
  input: {
    name: string;
    description?: string | null;
    icon?: string | null;
    imageUrl?: string | null;
    parentId?: number | null;
    sortOrder?: number;
  },
  userId: number,
  ipAddress?: string
) {
  if (input.parentId) {
    const [parent] = await db
      .select({ id: categories.id, parentId: categories.parentId })
      .from(categories)
      .where(eq(categories.id, input.parentId))
      .limit(1);
    if (!parent) {
      throw new NotFoundError('Parent category not found');
    }
  }

  const slug = await ensureUniqueSlug(input.name);

  const [created] = await db
    .insert(categories)
    .values({
      name: input.name,
      slug,
      description: input.description ?? null,
      icon: input.icon ?? null,
      imageUrl: input.imageUrl ?? null,
      parentId: input.parentId ?? null,
      sortOrder: input.sortOrder ?? 0,
      status: 'active',
    })
    .returning();

  await logActivity({
    userId,
    action: 'CATEGORY_CREATED',
    module: 'categories',
    entityType: 'category',
    entityId: created.id,
    entityLabel: created.name,
    ipAddress,
  });

  return created;
}

export async function updateCategory(
  id: number,
  input: {
    name?: string;
    description?: string | null;
    icon?: string | null;
    imageUrl?: string | null;
    parentId?: number | null;
    sortOrder?: number;
    status?: 'active' | 'archived';
  },
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing) {
    throw new NotFoundError('Category not found');
  }

  if (input.parentId !== undefined && input.parentId !== null) {
    if (input.parentId === id) {
      throw new BadRequestError('A category cannot be its own parent');
    }
    const [parent] = await db
      .select({ id: categories.id, parentId: categories.parentId })
      .from(categories)
      .where(eq(categories.id, input.parentId))
      .limit(1);
    if (!parent) {
      throw new NotFoundError('Parent category not found');
    }
    if (parent.parentId === id) {
      throw new BadRequestError('Cannot move a parent category under its own child category');
    }
  }

  const slug = input.name ? await ensureUniqueSlug(input.name, id) : existing.slug;

  const [updated] = await db
    .update(categories)
    .set({
      ...(input.name !== undefined ? { name: input.name, slug } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(categories.id, id))
    .returning();

  await logActivity({
    userId,
    action: input.status === 'archived' ? 'CATEGORY_ARCHIVED' : 'CATEGORY_UPDATED',
    module: 'categories',
    entityType: 'category',
    entityId: updated.id,
    entityLabel: updated.name,
    ipAddress,
  });

  return updated;
}

export async function deleteCategory(
  id: number,
  reassignToCategoryId: number | undefined,
  userId: number,
  ipAddress?: string
) {
  const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  if (!existing) {
    throw new NotFoundError('Category not found');
  }

  const childRows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.parentId, id));

  if (childRows.length > 0 && !reassignToCategoryId) {
    throw new ConflictError(
      `Cannot delete category "${existing.name}" because it has ${childRows.length} subcategories.`
    );
  }

  const affectedCategoryIds = [id, ...childRows.map((c) => c.id)];

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products)
    .where(inArray(products.categoryId, affectedCategoryIds));

  if (count > 0 && !reassignToCategoryId) {
    throw new ConflictError(
      `Cannot delete category "${existing.name}" because ${count} product(s) are assigned to it. Reassign those products first.`,
      { productCount: count }
    );
  }

  if (reassignToCategoryId) {
    if (affectedCategoryIds.includes(reassignToCategoryId)) {
      throw new BadRequestError('Target reassignment category must be a different category');
    }

    const [target] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, reassignToCategoryId))
      .limit(1);

    if (!target) {
      throw new NotFoundError('Reassignment target category not found');
    }
  }

  await db.transaction(async (tx) => {
    if (reassignToCategoryId) {
      await tx
        .update(products)
        .set({ categoryId: reassignToCategoryId, updatedAt: new Date() })
        .where(inArray(products.categoryId, affectedCategoryIds));

      if (childRows.length > 0) {
        await tx
          .update(categories)
          .set({ parentId: reassignToCategoryId, updatedAt: new Date() })
          .where(eq(categories.parentId, id));
      }
    }

    await tx.delete(categories).where(eq(categories.id, id));

    await logActivity(
      {
        userId,
        action: 'CATEGORY_DELETED',
        module: 'categories',
        entityType: 'category',
        entityId: id,
        entityLabel: existing.name,
        details: reassignToCategoryId ? { reassignedTo: reassignToCategoryId, movedProducts: count } : undefined,
        ipAddress,
      },
      tx
    );
  });
}
