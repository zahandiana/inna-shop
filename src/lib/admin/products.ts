import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";

const { products, categories, brands, productCategories, productImages } = schema;

export const ADMIN_PAGE_SIZE = 50;

export type AdminProductFilters = {
  q?: string;
  status?: "publish" | "draft" | "all";
  stock?: "instock" | "outofstock" | "all";
  category?: number;
  page: number;
};

export async function listAdminProducts(f: AdminProductFilters) {
  const conds: (SQL | undefined)[] = [];
  if (f.q?.trim()) {
    const q = `%${f.q.trim().replace(/[%_\\]/g, "")}%`;
    conds.push(or(ilike(products.name, q), ilike(products.sku, q)));
  }
  if (f.status && f.status !== "all") conds.push(eq(products.status, f.status));
  if (f.stock === "outofstock") conds.push(eq(products.stockStatus, "outofstock"));
  if (f.stock === "instock") conds.push(ne(products.stockStatus, "outofstock"));
  if (f.category) {
    conds.push(
      inArray(
        products.id,
        db
          .select({ id: productCategories.productId })
          .from(productCategories)
          .where(eq(productCategories.categoryId, f.category)),
      ),
    );
  }
  const where = and(...conds);
  const [items, [{ total }]] = await Promise.all([
    db.query.products.findMany({
      where,
      orderBy: [desc(products.updatedAt)],
      limit: ADMIN_PAGE_SIZE,
      offset: (f.page - 1) * ADMIN_PAGE_SIZE,
      columns: {
        id: true,
        name: true,
        sku: true,
        price: true,
        regularPrice: true,
        status: true,
        stockStatus: true,
        stockQuantity: true,
        manageStock: true,
        updatedAt: true,
        localEditedAt: true,
        wpId: true,
      },
      with: {
        primaryCategory: { columns: { name: true } },
        brand: { columns: { name: true } },
        images: { columns: { sourceUrl: true }, orderBy: asc(productImages.position), limit: 1 },
      },
    }),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export async function getAdminProduct(id: number) {
  return db.query.products.findFirst({
    where: eq(products.id, id),
    with: {
      images: { orderBy: asc(productImages.position) },
      categories: { columns: { categoryId: true } },
      priceHistory: {
        orderBy: desc(schema.priceHistory.changedAt),
        limit: 10,
      },
    },
  });
}

export async function getFormOptions() {
  const [cats, brandRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        parentId: categories.parentId,
      })
      .from(categories)
      .orderBy(asc(categories.name)),
    db.select({ id: brands.id, name: brands.name }).from(brands).orderBy(asc(brands.name)),
  ]);
  return { categories: cats, brands: brandRows };
}

export async function getDashboardStats() {
  const [[p], [o]] = await Promise.all([
    db
      .select({
        published: sql<number>`count(*) filter (where ${products.status} = 'publish')::int`,
        drafts: sql<number>`count(*) filter (where ${products.status} = 'draft')::int`,
        outOfStock: sql<number>`count(*) filter (where ${products.status} = 'publish' and ${products.stockStatus} = 'outofstock')::int`,
        noImage: sql<number>`count(*) filter (where ${products.status} = 'publish' and not exists (select 1 from ${productImages} pi where pi.product_id = ${products.id}))::int`,
        editedLocally: sql<number>`count(${products.localEditedAt})::int`,
      })
      .from(products),
    db
      .select({
        total: sql<number>`count(*)::int`,
        last30: sql<number>`count(*) filter (where ${schema.orders.createdAt} > now() - interval '30 days')::int`,
      })
      .from(schema.orders),
  ]);
  return { products: p, orders: o };
}

/** Un slug liber: „nume”, apoi „nume-2”, „nume-3”… (ignorând produsul curent). */
export async function uniqueProductSlug(base: string, exceptId?: number) {
  const rows = await db
    .select({ slug: products.slug, id: products.id })
    .from(products)
    .where(or(eq(products.slug, base), ilike(products.slug, `${base}-%`)));
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}
