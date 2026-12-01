import "server-only";
import { cache } from "react";
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";

const { products, categories, productCategories, contents, brands } = schema;

const PUBLIC = and(eq(products.status, "publish"), ne(products.catalogVisibility, "hidden"));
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
  brand: { columns: { name: true } },
  images: {
    columns: { sourceUrl: true, alt: true },
    orderBy: asc(schema.productImages.position),
    limit: 1,
  },
} as const;

export type SortKey = "recomandate" | "pret-crescator" | "pret-descrescator" | "noutati";
export const SORTS: { key: SortKey; label: string }[] = [
  { key: "recomandate", label: "Recomandate" },
  { key: "noutati", label: "Cele mai noi" },
  { key: "pret-crescator", label: "Preț crescător" },
  { key: "pret-descrescator", label: "Preț descrescător" },
];

function orderFor(sort: SortKey): SQL[] {
  switch (sort) {
    case "pret-crescator":
      return [sql`${products.price} asc nulls last`, asc(products.name)];
    case "pret-descrescator":
      return [sql`${products.price} desc nulls last`, asc(products.name)];
    case "noutati":
      return [desc(products.publishedAt)];
    default:
      return [
        desc(products.featured),
        sql`(${products.stockStatus} = 'instock') desc`,
        desc(products.totalSales),
        desc(products.publishedAt),
      ];
  }
}

export function parseSort(v: unknown): SortKey {
  return SORTS.some((s) => s.key === v) ? (v as SortKey) : "recomandate";
}

/** Elimină diacriticele românești (numele produselor din WordPress sunt fără diacritice). */
const plain = (col: SQL | typeof products.name) =>
  sql`translate(lower(${col}), 'ăâîșşțţ', 'aaissstt')`;
export const stripDiacritics = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/* ───────────── Categorii ───────────── */

/** Toate categoriile cu numărul de produse publice (memorat per cerere: sidebar + pagină). */
export const getCategoriesWithCounts = cache(async () => {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      parentId: categories.parentId,
      count: sql<number>`count(distinct ${products.id})::int`,
    })
    .from(categories)
    .leftJoin(productCategories, eq(productCategories.categoryId, categories.id))
    .leftJoin(products, and(eq(products.id, productCategories.productId), PUBLIC))
    .groupBy(categories.id)
    .orderBy(asc(categories.menuOrder), asc(categories.name));
});

/** Numărul de produse publice distincte din mai multe categorii (pentru „lumi”). */
export async function countProductsInCategories(slugs: string[]) {
  if (!slugs.length) return 0;
  const [row] = await db
    .select({ n: sql<number>`count(distinct ${products.id})::int` })
    .from(products)
    .innerJoin(productCategories, eq(productCategories.productId, products.id))
    .innerJoin(categories, eq(categories.id, productCategories.categoryId))
    .where(and(PUBLIC, inArray(categories.slug, slugs)));
  return row?.n ?? 0;
}

export async function getTopCategories() {
  return db.query.categories.findMany({
    where: isNull(categories.parentId),
    orderBy: [asc(categories.menuOrder), asc(categories.name)],
    columns: { id: true, name: true, slug: true },
  });
}

export async function getCategoryBySlug(slug: string) {
  return db.query.categories.findFirst({
    where: eq(categories.slug, slug),
    with: { children: { columns: { name: true, slug: true } } },
  });
}

/** Subinterogare: produsele din categoriile date și din subcategoriile lor directe. */
function productIdsInCategories(categoryIds: number[]) {
  const childIds = db
    .select({ id: categories.id })
    .from(categories)
    .where(inArray(categories.parentId, categoryIds));
  return db
    .selectDistinct({ id: productCategories.productId })
    .from(productCategories)
    .where(
      or(
        inArray(productCategories.categoryId, categoryIds),
        inArray(productCategories.categoryId, childIds),
      ),
    );
}

export async function getListing(
  categoryIds: number[],
  opts: { page: number; sort: SortKey; brand?: string; pageSize?: number },
) {
  const size = opts.pageSize ?? PAGE_SIZE;
  if (!categoryIds.length) return { items: [], total: 0, pages: 1 };
  const brandRow = opts.brand
    ? await db.query.brands.findFirst({ where: eq(brands.slug, opts.brand), columns: { id: true } })
    : undefined;

  const where = and(
    PUBLIC,
    inArray(products.id, productIdsInCategories(categoryIds)),
    brandRow ? eq(products.brandId, brandRow.id) : undefined,
  );
  const [items, [{ total }]] = await Promise.all([
    db.query.products.findMany({
      where,
      orderBy: orderFor(opts.sort),
      limit: size,
      offset: (opts.page - 1) * size,
      columns: cardColumns,
      with: cardWith,
    }),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / size)) };
}

/** Brandurile prezente în categoriile date, cu numărul de produse. */
export async function getListingBrands(categoryIds: number[]) {
  if (!categoryIds.length) return [];
  return db
    .select({ name: brands.name, slug: brands.slug, count: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(and(PUBLIC, inArray(products.id, productIdsInCategories(categoryIds))))
    .groupBy(brands.id)
    .orderBy(desc(sql`count(*)`), asc(brands.name));
}

/* ───────────── Produse ───────────── */

export async function getLatestProducts(limit = 12) {
  return db.query.products.findMany({
    where: and(PUBLIC, eq(products.stockStatus, "instock")),
    orderBy: desc(products.publishedAt),
    limit,
    columns: cardColumns,
    with: cardWith,
  });
}

export async function getProductBySlug(slug: string) {
  return db.query.products.findFirst({
    where: and(eq(products.slug, slug), eq(products.status, "publish")),
    with: {
      primaryCategory: { columns: { id: true, name: true, slug: true } },
      brand: { columns: { name: true, slug: true } },
      images: { orderBy: asc(schema.productImages.position) },
      variants: { orderBy: asc(schema.productVariants.menuOrder) },
    },
  });
}

export async function getRelatedProducts(productId: number, categoryId: number | null, limit = 4) {
  if (!categoryId) return [];
  return db.query.products.findMany({
    where: and(
      PUBLIC,
      ne(products.id, productId),
      eq(products.primaryCategoryId, categoryId),
      eq(products.stockStatus, "instock"),
    ),
    orderBy: [desc(products.totalSales), desc(products.publishedAt)],
    limit,
    columns: cardColumns,
    with: cardWith,
  });
}

export async function searchProducts(q: string, page: number, sort: SortKey) {
  const words = stripDiacritics(q)
    .split(/\s+/)
    .map((w) => w.replace(/[%_\\]/g, ""))
    .filter((w) => w.length > 1)
    .slice(0, 6);
  if (!words.length) return { items: [], total: 0, pages: 1 };

  // Subinterogare cu join explicit (în interogările relaționale Drizzle redenumește tabela
  // „products”, așa că o subinterogare corelată către brands ar referi greșit coloanele).
  const haystack = sql`${plain(products.name)} || ' ' || coalesce(${products.sku}, '') || ' ' || ${plain(sql`coalesce(${brands.name}, '')`)}`;
  const matching = db
    .select({ id: products.id })
    .from(products)
    .leftJoin(brands, eq(brands.id, products.brandId))
    .where(and(...words.map((w) => sql`${haystack} like ${"%" + w + "%"}`)));
  const where = and(PUBLIC, inArray(products.id, matching));

  const [items, [{ total }]] = await Promise.all([
    db.query.products.findMany({
      where,
      orderBy: orderFor(sort),
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      columns: cardColumns,
      with: cardWith,
    }),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/* ───────────── Branduri ───────────── */

export async function getTopBrands(limit = 30) {
  return db
    .select({ name: brands.name, slug: brands.slug, count: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(PUBLIC)
    .groupBy(brands.id)
    .orderBy(desc(sql`count(*)`))
    .limit(limit);
}

/* ───────────── Conținut ───────────── */

export async function getContentByPath(path: string) {
  return db.query.contents.findFirst({
    where: and(eq(contents.path, path), eq(contents.status, "publish")),
  });
}

/** Paginile informative din WordPress (termeni, contact etc.), fără pagina de start și coș. */
export async function getFooterPages() {
  const skip = new Set([
    "acasa",
    "shop",
    "cart",
    "cos",
    "checkout",
    "my-account",
    "contul-meu",
    "wishlist",
    "compare",
  ]);
  const rows = await db
    .select({ path: contents.path, title: contents.title })
    .from(contents)
    .where(and(eq(contents.type, "page"), eq(contents.status, "publish")))
    .orderBy(asc(contents.menuOrder), asc(contents.title));
  return rows.filter((r) => !skip.has(r.path) && !r.path.includes("/"));
}

/* ───────────── Prima pagină ───────────── */

export async function getBestSellers(limit = 8) {
  return db.query.products.findMany({
    where: and(PUBLIC, eq(products.stockStatus, "instock")),
    orderBy: [desc(products.totalSales), desc(products.publishedAt)],
    limit,
    columns: cardColumns,
    with: cardWith,
  });
}

/** Categoriile cele mai mari, fiecare cu până la 3 imagini de produs (pentru carduri vizuale). */
export async function getCategoryTiles(limit = 8) {
  const cats = (await getCategoriesWithCounts())
    .filter((c) => !c.parentId && c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
  if (!cats.length) return [];
  const rows = await db.execute<{ category_id: number; source_url: string }>(sql`
    select category_id, source_url from (
      select pc.category_id, pi.source_url,
             row_number() over (partition by pc.category_id order by p.total_sales desc, p.id desc) as rn
      from ${productCategories} pc
      join ${products} p on p.id = pc.product_id
        and p.status = 'publish' and p.stock_status = 'instock'
      join ${schema.productImages} pi on pi.product_id = p.id and pi.position = 0
      where pc.category_id in (${sql.join(
        cats.map((c) => sql`${c.id}`),
        sql`, `,
      )})
    ) t where rn <= 3`);
  const images = new Map<number, string[]>();
  for (const r of rows.rows) {
    images.set(r.category_id, [...(images.get(r.category_id) ?? []), r.source_url]);
  }
  return cats.map((c) => ({ ...c, images: images.get(c.id) ?? [] }));
}

/** Fapte reale despre magazin, pentru banda de încredere (nimic inventat). */
export async function getStoreFacts() {
  const [gw, [brandCount]] = await Promise.all([
    db.query.settings.findFirst({ where: eq(schema.settings.key, "wc.payment_gateways") }),
    db
      .select({ n: sql<number>`count(distinct ${products.brandId})::int` })
      .from(products)
      .where(PUBLIC),
  ]);
  const gateways = ((gw?.value as { id: string; title: string }[] | undefined) ?? []).map((g) => ({
    id: g.id,
    title: g.title,
  }));
  return { gateways, brandCount: brandCount?.n ?? 0 };
}

export type ProductCardData = Awaited<ReturnType<typeof getLatestProducts>>[number];
