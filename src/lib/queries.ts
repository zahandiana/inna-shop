import "server-only";
import { cache } from "react";
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { TAGS, type ListingFilters, type TagKey } from "@/lib/filters";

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

/**
 * Prețul de referință pentru reduceri (Directiva Omnibus): cel mai mic preț practicat în
 * ultimele 30 de zile înainte de prețul curent. Fără istoric → prețul întreg.
 */
export const refPriceSql = sql<string | null>`coalesce((
  select min(x.price) from (
    select ph.price from price_history ph
    where ph.product_id = ${products.id}
      and ph.changed_at > now() - interval '30 days'
      and ph.id <> (select max(h.id) from price_history h where h.product_id = ${products.id})
    union all
    (select ph.price from price_history ph
      where ph.product_id = ${products.id} and ph.changed_at <= now() - interval '30 days'
      order by ph.changed_at desc limit 1)
  ) x
), ${products.regularPrice})`;

const cardExtras = { refPrice: refPriceSql.as("ref_price") };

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

/* ───────────── Listări cu filtre ───────────── */

/** Ce listăm: produsele unor categorii sau rezultatele unei căutări. */
export type Scope = { categoryIds: number[] } | { q: string };

export function searchWords(q: string) {
  return stripDiacritics(q)
    .split(/\s+/)
    .map((w) => w.replace(/[%_\\]/g, ""))
    .filter((w) => w.length > 1)
    .slice(0, 6);
}

function scopeCond(scope: Scope): SQL {
  if ("categoryIds" in scope) {
    return scope.categoryIds.length
      ? inArray(products.id, productIdsInCategories(scope.categoryIds))
      : sql`false`;
  }
  const words = searchWords(scope.q);
  if (!words.length) return sql`false`;
  // Subinterogare cu join explicit (în interogările relaționale Drizzle redenumește tabela
  // „products”, așa că o subinterogare corelată către brands ar referi greșit coloanele).
  const haystack = sql`${plain(products.name)} || ' ' || coalesce(${products.sku}, '') || ' ' || ${plain(sql`coalesce(${brands.name}, '')`)}`;
  const matching = db
    .select({ id: products.id })
    .from(products)
    .leftJoin(brands, eq(brands.id, products.brandId))
    .where(and(...words.map((w) => sql`${haystack} like ${"%" + w + "%"}`)));
  return inArray(products.id, matching);
}

type Facet = "brand" | "tags" | "price" | "stock" | "sale";

const tagCond = (key: TagKey) => {
  const t = TAGS.find((x) => x.key === key)!;
  return sql`${plain(products.name)} ~ ${t.pattern}`;
};

/** Condițiile SQL pentru filtre; `except` le omite pe cele ale fațetei pentru care numărăm. */
function filterConds(f: ListingFilters, except: Facet[] = []): (SQL | undefined)[] {
  const skip = new Set(except);
  return [
    !skip.has("brand") && f.brands.length
      ? inArray(
          products.brandId,
          db.select({ id: brands.id }).from(brands).where(inArray(brands.slug, f.brands)),
        )
      : undefined,
    ...(!skip.has("tags") ? f.tags.map(tagCond) : []),
    !skip.has("price") && f.priceMin ? sql`${products.price} >= ${f.priceMin}` : undefined,
    !skip.has("price") && f.priceMax ? sql`${products.price} <= ${f.priceMax}` : undefined,
    !skip.has("stock") && f.inStock ? ne(products.stockStatus, "outofstock") : undefined,
    !skip.has("sale") && f.sale ? sql`${products.price} < ${refPriceSql}` : undefined,
  ];
}

const NO_FILTERS: ListingFilters = { brands: [], tags: [], inStock: false, sale: false };

export async function getListing(
  scope: Scope,
  filters: ListingFilters = NO_FILTERS,
  opts: { page: number; sort: SortKey; pageSize?: number } = { page: 1, sort: "recomandate" },
) {
  const size = opts.pageSize ?? PAGE_SIZE;
  const where = and(PUBLIC, scopeCond(scope), ...filterConds(filters));
  const [items, [{ total }]] = await Promise.all([
    db.query.products.findMany({
      where,
      orderBy: orderFor(opts.sort),
      limit: size,
      offset: (opts.page - 1) * size,
      columns: cardColumns,
      extras: cardExtras,
      with: cardWith,
    }),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / size)) };
}

/**
 * Numărătorile pentru panoul de filtre. Fiecare fațetă își ignoră propriul filtru
 * (ca să poți bifa încă un brand și să vezi câte produse ar adăuga).
 */
export async function getFacets(scope: Scope, f: ListingFilters) {
  const base = [PUBLIC, scopeCond(scope)];
  const countWhere = (cond: SQL, except: Facet[]) =>
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(products)
      .where(and(...base, ...filterConds(f, except), cond))
      .then((r) => r[0]?.n ?? 0);

  const [brandRows, inStock, sale, tagCounts, [range]] = await Promise.all([
    db
      .select({ name: brands.name, slug: brands.slug, count: sql<number>`count(*)::int` })
      .from(products)
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(and(...base, ...filterConds(f, ["brand"])))
      .groupBy(brands.id)
      .orderBy(desc(sql`count(*)`), asc(brands.name)),
    countWhere(ne(products.stockStatus, "outofstock"), ["stock"]),
    countWhere(sql`${products.price} < ${refPriceSql}`, ["sale"]),
    // Etichetele se combină cu ȘI, deci numărul unei etichete include celelalte bifate.
    Promise.all(TAGS.map((t) => countWhere(tagCond(t.key), []))),
    db
      .select({
        min: sql<string | null>`floor(min(${products.price}))`,
        max: sql<string | null>`ceil(max(${products.price}))`,
      })
      .from(products)
      .where(and(...base)),
  ]);
  return {
    brands: brandRows,
    tags: TAGS.map((t, i) => ({ key: t.key, label: t.label, count: tagCounts[i] })),
    inStock,
    sale,
    priceRange: { min: Number(range?.min ?? 0), max: Number(range?.max ?? 0) },
  };
}

/** Categoriile în care apar rezultatele (pentru căutare), cu filtrele aplicate. */
export async function getScopeCategories(scope: Scope, f: ListingFilters) {
  return db
    .select({
      name: categories.name,
      slug: categories.slug,
      count: sql<number>`count(distinct ${products.id})::int`,
    })
    .from(products)
    .innerJoin(productCategories, eq(productCategories.productId, products.id))
    .innerJoin(categories, eq(categories.id, productCategories.categoryId))
    .where(and(PUBLIC, scopeCond(scope), ...filterConds(f)))
    .groupBy(categories.id)
    .orderBy(desc(sql`count(distinct ${products.id})`))
    .limit(12);
}

/* ───────────── Produse ───────────── */

export async function getLatestProducts(limit = 12) {
  return db.query.products.findMany({
    where: and(PUBLIC, eq(products.stockStatus, "instock")),
    orderBy: desc(products.publishedAt),
    limit,
    columns: cardColumns,
    extras: cardExtras,
    with: cardWith,
  });
}

export async function getProductBySlug(slug: string) {
  return db.query.products.findFirst({
    where: and(eq(products.slug, slug), eq(products.status, "publish")),
    extras: cardExtras,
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
    extras: cardExtras,
    with: cardWith,
  });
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
    extras: cardExtras,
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
