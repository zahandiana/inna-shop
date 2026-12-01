import "server-only";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/db";

const { products, categories, productCategories, contents, redirects } = schema;

const PUBLIC = eq(products.status, "publish");
export const PAGE_SIZE = 24;

const cardColumns = {
  id: true,
  name: true,
  slug: true,
  price: true,
  regularPrice: true,
  stockStatus: true,
  type: true,
} as const;

const cardWith = {
  primaryCategory: { columns: { slug: true } },
  images: {
    columns: { sourceUrl: true, alt: true },
    orderBy: asc(schema.productImages.position),
    limit: 1,
  },
} as const;

export async function getTopCategories() {
  return db.query.categories.findMany({
    where: isNull(categories.parentId),
    orderBy: [asc(categories.menuOrder), asc(categories.name)],
    columns: { id: true, name: true, slug: true },
  });
}

export async function getLatestProducts(limit = 12) {
  return db.query.products.findMany({
    where: PUBLIC,
    orderBy: desc(products.publishedAt),
    limit,
    columns: cardColumns,
    with: cardWith,
  });
}

export async function getCategoryBySlug(slug: string) {
  return db.query.categories.findFirst({
    where: eq(categories.slug, slug),
    with: { children: { columns: { name: true, slug: true } } },
  });
}

export async function getCategoryProducts(categoryId: number, page: number) {
  // Include produsele din subcategorii (un nivel).
  const children = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.parentId, categoryId));
  const catIds = [categoryId, ...children.map((c) => c.id)];

  const idsQuery = db
    .selectDistinct({ id: productCategories.productId })
    .from(productCategories)
    .where(inArray(productCategories.categoryId, catIds));

  const where = and(PUBLIC, inArray(products.id, idsQuery));
  const [items, [{ total }]] = await Promise.all([
    db.query.products.findMany({
      where,
      orderBy: [desc(products.featured), asc(products.name)],
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      columns: cardColumns,
      with: cardWith,
    }),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getProductBySlug(slug: string) {
  return db.query.products.findFirst({
    where: and(eq(products.slug, slug), PUBLIC),
    with: {
      primaryCategory: { columns: { name: true, slug: true } },
      brand: { columns: { name: true, slug: true } },
      images: { orderBy: asc(schema.productImages.position) },
      variants: { orderBy: asc(schema.productVariants.menuOrder) },
    },
  });
}

export async function getContentByPath(path: string) {
  return db.query.contents.findFirst({
    where: and(eq(contents.path, path), eq(contents.status, "publish")),
  });
}

export async function getAllRedirects() {
  return db
    .select({ from: redirects.fromPath, to: redirects.toPath, code: redirects.statusCode })
    .from(redirects);
}

export type ProductCardData = Awaited<ReturnType<typeof getLatestProducts>>[number];
