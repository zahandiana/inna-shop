/**
 * Produse (toate statusurile), variații, imagini, categorii, etichete, branduri, recenzii.
 * Rulează după `taxonomies`.
 */
import { eq } from "drizzle-orm";
import { schema } from "../../../src/db";
import { limited, type Ctx, type StepResult } from "../context";
import type { WcProduct, WcReview, WcVariation } from "../wc-types";
import {
  conflictUpdateAll,
  date,
  decodeEntities,
  emptyToNull,
  extractSeo,
  money,
  pathOf,
  Progress,
  rewriteWpUrls,
} from "../utils";
import { wpIdMap } from "./taxonomies";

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

  const total = await wp.count("wc", "/products", { status: "any" });
  const progress = new Progress("produse", opts.limit ? Math.min(opts.limit, total) : total);
  let variantCount = 0;
  let imageCount = 0;

  const iter = wp.paginate<WcProduct>("wc", "/products", {
    status: "any",
    orderby: "id",
    order: "asc",
  });
  for await (const p of limited(iter, opts.limit)) {
    // Categoria din URL-ul vechi (/shop/<categorie>/<produs>/) → păstrăm același URL.
    const permalinkCat = pathOf(p.permalink).split("/").at(-2);
    const primaryCategoryId =
      (permalinkCat && catBySlug.get(permalinkCat)) ||
      (p.categories[0] ? catMap.get(p.categories[0].id) : undefined) ||
      null;

    const values = {
      wpId: p.id,
      type: productType(p.type),
      status: p.status,
      name: decodeEntities(p.name),
      slug: p.slug || `produs-${p.id}`,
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

    const [row] = await db
      .insert(schema.products)
      .values(values)
      .onConflictDoUpdate({ target: schema.products.wpId, set: conflictUpdateAll(schema.products) })
      .returning({ id: schema.products.id });

    // Relațiile se rescriu complet la fiecare rulare (idempotent).
    await db.transaction(async (tx) => {
      await tx
        .delete(schema.productCategories)
        .where(eq(schema.productCategories.productId, row.id));
      const catIds = p.categories.map((c) => catMap.get(c.id)).filter((x): x is number => !!x);
      if (catIds.length)
        await tx
          .insert(schema.productCategories)
          .values(catIds.map((categoryId) => ({ productId: row.id, categoryId })))
          .onConflictDoNothing();

      await tx.delete(schema.productTags).where(eq(schema.productTags.productId, row.id));
      const tagIds = p.tags.map((t) => tagMap.get(t.id)).filter((x): x is number => !!x);
      if (tagIds.length)
        await tx
          .insert(schema.productTags)
          .values(tagIds.map((tagId) => ({ productId: row.id, tagId })))
          .onConflictDoNothing();

      await tx.delete(schema.productImages).where(eq(schema.productImages.productId, row.id));
      if (p.images.length)
        await tx
          .insert(schema.productImages)
          .values(
            p.images.map((img, position) => ({
              productId: row.id,
              wpMediaId: img.id || null,
              sourceUrl: img.src,
              alt: img.alt || null,
              position,
            })),
          )
          .onConflictDoNothing();
    });
    imageCount += p.images.length;

    if (p.type === "variable" && p.variations.length) {
      const variations = await wp.all<WcVariation>("wc", `/products/${p.id}/variations`);
      for (const v of variations) {
        await db
          .insert(schema.productVariants)
          .values({
            wpId: v.id,
            productId: row.id,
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
          })
          .onConflictDoUpdate({
            target: schema.productVariants.wpId,
            set: conflictUpdateAll(schema.productVariants),
          });
      }
      variantCount += variations.length;
    }
    progress.tick();
  }

  return { products: progress.count, variants: variantCount, images: imageCount };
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
