/**
 * Pagini și articole WordPress (HTML randat, inclusiv Elementor), media, redirect-uri.
 */
import { createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { eq, isNull, isNotNull } from "drizzle-orm";
import { schema } from "../../../src/db";
import { productPath, categoryPath } from "../../../src/lib/urls";
import { limited, type Ctx, type StepResult } from "../context";
import type { WpContent, WpMedia } from "../wc-types";
import {
  conflictUpdateAll,
  date,
  decodeEntities,
  extractSeo,
  mapLimit,
  pathOf,
  Progress,
  rewriteWpUrls,
  uploadsLocalPath,
  warn,
} from "../utils";

export async function content(ctx: Ctx): Promise<StepResult> {
  const { db, wp, env, opts } = ctx;
  const stats: StepResult = {};
  // Cu Application Password putem lua și ciornele; fără, doar ce e publicat.
  const status = wp.hasWpAuth() ? "publish,draft,private" : "publish";

  for (const [type, endpoint] of [
    ["page", "/pages"],
    ["post", "/posts"],
  ] as const) {
    let n = 0;
    const iter = wp.paginate<WpContent>("wp", endpoint, { status, _embed: "wp:featuredmedia" });
    for await (const c of limited(iter, opts.limit)) {
      const featured = (
        c as unknown as { _embedded?: { "wp:featuredmedia"?: { source_url?: string }[] } }
      )._embedded?.["wp:featuredmedia"]?.[0]?.source_url;
      const p = pathOf(c.link).replace(/^\/+/, "") || "acasa";
      await db
        .insert(schema.contents)
        .values({
          wpId: c.id,
          type,
          status: c.status,
          path: c.status === "publish" ? p : `_${c.status}/${c.id}`,
          slug: c.slug || String(c.id),
          title: decodeEntities(c.title.rendered),
          contentHtml: rewriteWpUrls(c.content.rendered, env.WP_URL),
          excerpt: rewriteWpUrls(c.excerpt.rendered, env.WP_URL),
          parentWpId: c.parent || null,
          menuOrder: c.menu_order ?? 0,
          template: c.template || null,
          featuredImageUrl: featured ?? null,
          seo: extractSeo([], c.yoast_head_json),
          publishedAt: date(c.date_gmt),
          modifiedAt: date(c.modified_gmt),
          wpRaw: c,
        })
        .onConflictDoUpdate({
          target: [schema.contents.type, schema.contents.wpId],
          set: conflictUpdateAll(schema.contents),
        });
      n++;
    }
    stats[type === "page" ? "pages" : "posts"] = n;
  }
  return stats;
}

/**
 * Înregistrează toate fișierele din biblioteca media. Cu `--download-media`
 * le descarcă în MEDIA_DIR păstrând structura wp-content/uploads/AAAA/LL/.
 * Imaginile de produs sunt adăugate și ele, chiar dacă nu apar în /media.
 */
export async function mediaStep(ctx: Ctx): Promise<StepResult> {
  const { db, wp, opts } = ctx;
  let registered = 0;

  for await (const m of limited(wp.paginate<WpMedia>("wp", "/media"), opts.limit)) {
    await db
      .insert(schema.media)
      .values({
        wpId: m.id,
        sourceUrl: m.source_url,
        localPath: uploadsLocalPath(m.source_url),
        mimeType: m.mime_type,
        title: decodeEntities(m.title?.rendered ?? ""),
        alt: m.alt_text || null,
        width: m.media_details?.width ?? null,
        height: m.media_details?.height ?? null,
        fileSize: m.media_details?.filesize ?? null,
      })
      .onConflictDoUpdate({
        target: schema.media.sourceUrl,
        set: conflictUpdateAll(schema.media, ["downloadedAt"]),
      });
    registered++;
  }

  // Imaginile de produs (pot lipsi din /media dacă au fost importate cu WP All Import).
  const productImgs = await db
    .selectDistinct({ src: schema.productImages.sourceUrl })
    .from(schema.productImages);
  for (const { src } of productImgs) {
    await db
      .insert(schema.media)
      .values({ sourceUrl: src, localPath: uploadsLocalPath(src) })
      .onConflictDoNothing();
  }

  if (!opts.downloadMedia) {
    console.log("  (fișierele nu au fost descărcate — rulează cu --download-media)");
    return { registered, productImages: productImgs.length };
  }

  const pending = await db
    .select({ id: schema.media.id, src: schema.media.sourceUrl, local: schema.media.localPath })
    .from(schema.media)
    .where(isNull(schema.media.downloadedAt));
  const progress = new Progress("descărcate", pending.length);
  let failed = 0;

  await mapLimit(pending, 6, async (m) => {
    if (!m.local) return progress.tick();
    const dest = path.join(opts.mediaDir, m.local.replace(/^\/uploads\//, ""));
    try {
      const exists = await stat(dest).then(
        () => true,
        () => false,
      );
      if (!exists) {
        await mkdir(path.dirname(dest), { recursive: true });
        const res = await fetch(m.src);
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        await pipeline(
          Readable.fromWeb(res.body as unknown as WebReadableStream),
          createWriteStream(dest),
        );
      }
      await db
        .update(schema.media)
        .set({ downloadedAt: new Date() })
        .where(eq(schema.media.id, m.id));
    } catch (e) {
      failed++;
      warn("Imagini nedescărcate", `${m.src}: ${(e as Error).message}`);
    }
    progress.tick();
  });

  return {
    registered,
    productImages: productImgs.length,
    downloaded: pending.length - failed,
    failed,
  };
}

/**
 * Redirect-uri 301 pentru orice URL vechi care diferă de cel nou
 * (ex. dacă un produs și-a schimbat categoria principală).
 */
export async function redirectsStep({ db }: Ctx): Promise<StepResult> {
  let n = 0;
  const add = async (fromPath: string, toPath: string) => {
    const norm = (s: string) => s.replace(/\/+$/, "") || "/";
    if (norm(fromPath) === norm(toPath)) return;
    await db
      .insert(schema.redirects)
      .values({ fromPath: norm(fromPath), toPath })
      .onConflictDoUpdate({
        target: schema.redirects.fromPath,
        set: conflictUpdateAll(schema.redirects),
      });
    n++;
  };

  const rows = await db.query.products.findMany({
    columns: { slug: true, wpPermalink: true },
    where: isNotNull(schema.products.wpPermalink),
    with: { primaryCategory: { columns: { slug: true } } },
  });
  for (const p of rows) {
    await add(pathOf(p.wpPermalink!), productPath(p.slug, p.primaryCategory?.slug));
  }

  // Alias-uri frecvente din WooCommerce către structura curentă.
  const cats = await db.select({ slug: schema.categories.slug }).from(schema.categories);
  for (const c of cats) {
    await add(`/categorie-produs/${c.slug}`, categoryPath(c.slug));
    await add(`/product-category/${c.slug}`, categoryPath(c.slug));
  }
  return { redirects: n };
}
