/**
 * Produse (toate statusurile), variații, imagini, categorii, etichete, branduri, recenzii.
 * Rulează după `taxonomies`.
 */
import { inArray, isNull, sql } from "drizzle-orm";
import { schema } from "../../../src/db";
import { limited, type Ctx, type StepResult } from "../context";
import type { WcProduct, WcReview, WcVariation } from "../wc-types";
import {
  chunk,
  conflictUpdateAll,
  date,
  decodeEntities,
  emptyToNull,
  extractSeo,
  mapLimit,
  money,
  pathOf,
  Progress,
  rewriteWpUrls,
  uniqueBy,
} from "../utils";
import { createSlugAllocator, wpIdMap } from "./taxonomies";

const TYPES = new Set(["simple", "variable", "grouped", "external"]);
/** Tipuri adăugate de plugin-uri (bundle, subscription…) → „simple”; originalul rămâne în wpRaw. */
const productType = (t: string) =>
  (TYPES.has(t) ? t : "simple") as "simple" | "variable" | "grouped" | "external";

const STOCK = new Set(["instock", "outofstock", "onbackorder"]);
const stock = (s: string) =>
  (STOCK.has(s) ? s : "instock") as "instock" | "outofstock" | "onbackorder";

export async function products(ctx: Ctx): Promise<StepResult> {
  const { db, wp, env, opts } = ctx;
  const [catMap, tagMap, brandMap] = await Promise.all([
    wpIdMap(ctx, "categories"),
    wpIdMap(ctx, "tags"),
    wpIdMap(ctx, "brands"),
  ]);
  const catBySlug = new Map(
    (
      await db
        .select({ id: schema.categories.id, slug: schema.categories.slug })
        .from(schema.categories)
    ).map((c) => [c.slug, c.id]),
  );
  const productSlugs = createSlugAllocator(
    await db
      .select({ slug: schema.products.slug, wpId: schema.products.wpId })
      .from(schema.products),
    "products",
  );

  const total = await wp.count("wc", "/products", { status: "any" });
  const progress = new Progress("produse", opts.limit ? Math.min(opts.limit, total) : total);
  let variantCount = 0;
  let imageCount = 0;
  let protectedCount = 0;

  const toRow = (p: WcProduct): typeof schema.products.$inferInsert => {
    // Categoria din URL-ul vechi (/shop/<categorie>/<produs>/) → păstrăm același URL.
    const permalinkCat = pathOf(p.permalink).split("/").at(-2);
    const primaryCategoryId =
      (permalinkCat && catBySlug.get(permalinkCat)) ||
      (p.categories[0] ? catMap.get(p.categories[0].id) : undefined) ||
      null;
    return {
      wpId: p.id,
      type: productType(p.type),
      status: p.status,
      name: decodeEntities(p.name),
      slug: productSlugs.slug(p.slug || `produs-${p.id}`, p.id),
      sku: emptyToNull(p.sku),
      description: rewriteWpUrls(p.description, env.WP_URL),
      shortDescription: rewriteWpUrls(p.short_description, env.WP_URL),
      price: money(p.price),
      regularPrice: money(p.regular_price),
      salePrice: money(p.sale_price),
      saleFrom: date(p.date_on_sale_from_gmt),
      saleTo: date(p.date_on_sale_to_gmt),
      manageStock: Boolean(p.manage_stock),
      stockQuantity: p.stock_quantity,
      stockStatus: stock(p.stock_status),
      weight: emptyToNull(p.weight),
      dimensions: p.dimensions,
      featured: p.featured,
      catalogVisibility: p.catalog_visibility,
      taxStatus: p.tax_status,
      taxClass: emptyToNull(p.tax_class),
      primaryCategoryId,
      brandId: p.brands?.[0] ? (brandMap.get(p.brands[0].id) ?? null) : null,
      attributes: p.attributes.map((a) => ({
        wpId: a.id,
        name: a.name,
        options: a.options,
        visible: a.visible,
        variation: a.variation,
        position: a.position,
      })),
      defaultAttributes: p.default_attributes.map(({ name, option }) => ({ name, option })),
      upsellWpIds: p.upsell_ids,
      crossSellWpIds: p.cross_sell_ids,
      averageRating: money(p.average_rating),
      ratingCount: p.rating_count ?? 0,
      totalSales: Number(p.total_sales) || 0,
      seo: extractSeo(p.meta_data, p.yoast_head_json),
      wpPermalink: p.permalink,
      wpRaw: p,
      publishedAt: date(p.date_created_gmt),
      createdAt: date(p.date_created_gmt) ?? new Date(),
      updatedAt: date(p.date_modified_gmt) ?? new Date(),
    };
  };

  /** Scrie un lot de produse: 1 upsert + relațiile într-o tranzacție + variațiile. */
  const flush = async (batch: WcProduct[]) => {
    const ps = uniqueBy(batch, (p) => p.id);
    const rows = await db
      .insert(schema.products)
      .values(ps.map(toRow))
      .onConflictDoUpdate({
        target: schema.products.wpId,
        set: conflictUpdateAll(schema.products, ["localEditedAt"]),
        // Produsele modificate în adminul nou nu se mai suprascriu din WordPress.
        setWhere: isNull(schema.products.localEditedAt),
      })
      .returning({ id: schema.products.id, wpId: schema.products.wpId });
    const idByWp = new Map(rows.map((r) => [r.wpId!, r.id]));
    const ids = rows.map((r) => r.id);
    // Produsele editate în admin nu sunt returnate — nu le atingem nici relațiile.
    const kept = ps.filter((p) => idByWp.has(p.id));
    protectedCount += ps.length - kept.length;
    if (!kept.length) {
      progress.tick(ps.length);
      return;
    }

    const catRows = kept.flatMap((p) =>
      p.categories
        .map((c) => catMap.get(c.id))
        .filter((x): x is number => !!x)
        .map((categoryId) => ({ productId: idByWp.get(p.id)!, categoryId })),
    );
    const tagRows = kept.flatMap((p) =>
      p.tags
        .map((t) => tagMap.get(t.id))
        .filter((x): x is number => !!x)
        .map((tagId) => ({ productId: idByWp.get(p.id)!, tagId })),
    );
    const imageRows = kept.flatMap((p) =>
      p.images.map((img, position) => ({
        productId: idByWp.get(p.id)!,
        wpMediaId: img.id || null,
        sourceUrl: img.src,
        alt: img.alt || null,
        position,
      })),
    );
    imageCount += imageRows.length;

    // Relațiile se rescriu complet la fiecare rulare (idempotent).
    await db.transaction(async (tx) => {
      await tx
        .delete(schema.productCategories)
        .where(inArray(schema.productCategories.productId, ids));
      await tx.delete(schema.productTags).where(inArray(schema.productTags.productId, ids));
      await tx.delete(schema.productImages).where(inArray(schema.productImages.productId, ids));
      for (const c of chunk(catRows, 1000))
        await tx.insert(schema.productCategories).values(c).onConflictDoNothing();
      for (const c of chunk(tagRows, 1000))
        await tx.insert(schema.productTags).values(c).onConflictDoNothing();
      for (const c of chunk(imageRows, 500))
        await tx.insert(schema.productImages).values(c).onConflictDoNothing();
    });

    // Istoric de prețuri: înregistrăm prețul curent dacă diferă de ultima intrare.
    await db.execute(sql`
      insert into price_history (product_id, price, regular_price, source)
      select p.id, p.price, p.regular_price, 'wordpress' from products p
      where p.id in (${sql.join(
        kept.map((k) => sql`${idByWp.get(k.id)!}`),
        sql`, `,
      )})
        and not exists (
          select 1 from (
            select h.price, h.regular_price from price_history h
            where h.product_id = p.id order by h.changed_at desc, h.id desc limit 1
          ) last
          where last.price is not distinct from p.price
            and last.regular_price is not distinct from p.regular_price
        )`);

    const variable = kept.filter((p) => p.type === "variable" && p.variations.length);
    const lists = await mapLimit(variable, 6, (p) =>
      wp.all<WcVariation>("wc", `/products/${p.id}/variations`),
    );
    const variantRows = uniqueBy(
      variable.flatMap((p, i) =>
        lists[i].map((v) => ({
          wpId: v.id,
          productId: idByWp.get(p.id)!,
          sku: emptyToNull(v.sku),
          status: v.status,
          price: money(v.price),
          regularPrice: money(v.regular_price),
          salePrice: money(v.sale_price),
          manageStock: v.manage_stock === true,
          stockQuantity: v.stock_quantity,
          stockStatus: stock(v.stock_status),
          attributes: v.attributes.map(({ name, option }) => ({ name, option })),
          imageUrl: v.image?.src ?? null,
          weight: emptyToNull(v.weight),
          dimensions: v.dimensions,
          menuOrder: v.menu_order ?? 0,
          wpRaw: v,
        })),
      ),
      (v) => v.wpId,
    );
    for (const c of chunk(variantRows, 200)) {
      await db
        .insert(schema.productVariants)
        .values(c)
        .onConflictDoUpdate({
          target: schema.productVariants.wpId,
          set: conflictUpdateAll(schema.productVariants),
        });
    }
    variantCount += variantRows.length;
    progress.tick(ps.length);
  };

  const iter = wp.paginate<WcProduct>("wc", "/products", {
    status: "any",
    orderby: "id",
    order: "asc",
  });
  let batch: WcProduct[] = [];
  for await (const p of limited(iter, opts.limit)) {
    batch.push(p);
    if (batch.length >= 100) {
      await flush(batch);
      batch = [];
    }
  }
  if (batch.length) await flush(batch);

  return {
    products: progress.count,
    variants: variantCount,
    images: imageCount,
    ...(protectedCount ? { skippedEditedInAdmin: protectedCount } : {}),
  };
}

export async function reviews(ctx: Ctx): Promise<StepResult> {
  const { db, wp, opts } = ctx;
  const productMap = await wpIdMap(ctx, "products");
  let n = 0;
  let skipped = 0;
  const iter = wp.paginate<WcReview>("wc", "/products/reviews", { status: "all" });
  for await (const r of limited(iter, opts.limit)) {
    const productId = productMap.get(r.product_id);
    if (!productId) {
      skipped++;
      continue;
    }
    const values = {
      wpId: r.id,
      productId,
      reviewer: r.reviewer,
      reviewerEmail: r.reviewer_email || null,
      rating: r.rating,
      content: r.review,
      status: r.status,
      verified: r.verified,
      createdAt: date(r.date_created_gmt) ?? new Date(),
    };
    await db
      .insert(schema.productReviews)
      .values(values)
      .onConflictDoUpdate({
        target: schema.productReviews.wpId,
        set: conflictUpdateAll(schema.productReviews),
      });
    n++;
  }
  return { reviews: n, skippedNoProduct: skipped };
}
