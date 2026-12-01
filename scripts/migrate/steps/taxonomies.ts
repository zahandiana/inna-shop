/**
 * Categorii (cu ierarhie), etichete, branduri, atribute globale + termeni.
 */
import { eq, isNotNull } from "drizzle-orm";
import { schema } from "../../../src/db";
import type { Ctx, StepResult } from "../context";
import type { WcAttribute, WcAttributeTerm, WcBrand, WcCategory, WcTerm } from "../wc-types";
import {
  chunk,
  conflictUpdateAll,
  decodeEntities,
  mapLimit,
  Progress,
  uniqueBy,
  warn,
} from "../utils";

export async function taxonomies(ctx: Ctx): Promise<StepResult> {
  const { db, wp } = ctx;
  const stats: StepResult = {};

  // ── Categorii: pas 1 inserare, pas 2 părinți (după ce toate au ID local) ──
  const cats = await wp.all<WcCategory>("wc", "/products/categories");
  const catSlugs = await slugAllocator(ctx, "categories");
  for (const c of cats) {
    await db
      .insert(schema.categories)
      .values({
        wpId: c.id,
        name: decodeEntities(c.name),
        slug: catSlugs.slug(c.slug, c.id),
        description: c.description ? decodeEntities(c.description) : null,
        imageUrl: c.image?.src ?? null,
        menuOrder: c.menu_order ?? 0,
        wpRaw: c,
      })
      .onConflictDoUpdate({
        target: schema.categories.wpId,
        set: conflictUpdateAll(schema.categories, ["parentId", "seo"]),
      });
  }
  const catMap = await wpIdMap(ctx, "categories");
  for (const c of cats) {
    await db
      .update(schema.categories)
      .set({ parentId: c.parent ? (catMap.get(c.parent) ?? null) : null })
      .where(eq(schema.categories.wpId, c.id));
  }
  stats.categories = cats.length;

  // ── Etichete ──
  const tags = await wp.all<WcTerm>("wc", "/products/tags");
  const tagSlugs = await slugAllocator(ctx, "tags");
  const tagRows = uniqueBy(tags, (t) => t.id).map((t) => ({
    wpId: t.id,
    name: decodeEntities(t.name),
    slug: tagSlugs.slug(t.slug, t.id),
  }));
  for (const batch of chunk(tagRows, 500)) {
    await db
      .insert(schema.tags)
      .values(batch)
      .onConflictDoUpdate({ target: schema.tags.wpId, set: conflictUpdateAll(schema.tags) });
  }
  stats.tags = tags.length;

  // ── Branduri (WooCommerce Brands, inclus în WC ≥ 9.6) ──
  try {
    const brands = await wp.all<WcBrand>("wc", "/products/brands");
    const brandSlugs = await slugAllocator(ctx, "brands");
    for (const b of brands) {
      await db
        .insert(schema.brands)
        .values({
          wpId: b.id,
          name: decodeEntities(b.name),
          slug: brandSlugs.slug(b.slug, b.id),
          description: b.description || null,
          imageUrl: b.image?.src ?? null,
          wpRaw: b,
        })
        .onConflictDoUpdate({ target: schema.brands.wpId, set: conflictUpdateAll(schema.brands) });
    }
    stats.brands = brands.length;
  } catch (e) {
    warn("Branduri indisponibile", (e as Error).message.split("\n")[0]);
  }

  // ── Atribute globale (pa_*) + termeni ──
  // Optimizat pentru volume mari: atributele și termenii se scriu în loturi,
  // iar termenii se descarcă în paralel din WooCommerce.
  const attrs = (await wp.wc<WcAttribute[]>("/products/attributes")).data;
  const attrSlugs = await slugAllocator(ctx, "attributes");
  const attrIdByWp = new Map<number, number>();
  const attrRows = attrs.map((a) => ({
    wpId: a.id,
    name: decodeEntities(a.name),
    slug: attrSlugs.slug(a.slug, a.id),
  }));
  for (const batch of chunk(attrRows, 500)) {
    const rows = await db
      .insert(schema.attributes)
      .values(batch)
      .onConflictDoUpdate({
        target: schema.attributes.wpId,
        set: conflictUpdateAll(schema.attributes),
      })
      .returning({ id: schema.attributes.id, wpId: schema.attributes.wpId });
    for (const r of rows) attrIdByWp.set(r.wpId!, r.id);
  }

  const progress = new Progress("atribute (valori descărcate)", attrs.length);
  const termsByAttr = await mapLimit(attrs, 8, async (a) => {
    try {
      return await wp.all<WcAttributeTerm>("wc", `/products/attributes/${a.id}/terms`);
    } catch (e) {
      // Atribut „orfan” (taxonomia pa_* nu mai e înregistrată — frecvent după importuri):
      // păstrăm atributul, fără termeni, și continuăm.
      if (!/HTTP 404|taxonomy_invalid/.test((e as Error).message)) throw e;
      warn("Atribute fără taxonomie (păstrate fără valori)", `„${a.name}” #${a.id} (${a.slug})`);
      return null;
    } finally {
      progress.tick();
    }
  });

  // Slug-urile termenilor existenți (pentru re-rulări deterministe).
  const existing = await db
    .select({
      attributeId: schema.attributeTerms.attributeId,
      slug: schema.attributeTerms.slug,
      wpId: schema.attributeTerms.wpId,
    })
    .from(schema.attributeTerms);
  const existingByAttr = new Map<number, { slug: string; wpId: number | null }[]>();
  for (const t of existing) {
    const list = existingByAttr.get(t.attributeId) ?? [];
    list.push(t);
    existingByAttr.set(t.attributeId, list);
  }

  let orphanAttributes = 0;
  const termRows: (typeof schema.attributeTerms.$inferInsert)[] = [];
  attrs.forEach((a, i) => {
    const terms = termsByAttr[i];
    if (!terms) {
      orphanAttributes++;
      return;
    }
    const attributeId = attrIdByWp.get(a.id)!;
    const alloc = createSlugAllocator(existingByAttr.get(attributeId) ?? [], `valori ${a.slug}`);
    const seen = new Set<number>();
    for (const t of terms) {
      if (seen.has(t.id)) continue; // paginarea poate returna un termen de două ori
      seen.add(t.id);
      termRows.push({
        wpId: t.id,
        attributeId,
        name: decodeEntities(t.name),
        slug: alloc.slug(t.slug, t.id),
        menuOrder: t.menu_order ?? 0,
      });
    }
  });
  for (const batch of chunk(termRows, 500)) {
    await db
      .insert(schema.attributeTerms)
      .values(batch)
      .onConflictDoUpdate({
        target: [schema.attributeTerms.attributeId, schema.attributeTerms.wpId],
        set: conflictUpdateAll(schema.attributeTerms),
      });
  }

  stats.attributes = attrs.length;
  stats.attributeTerms = termRows.length;
  if (orphanAttributes) stats.orphanAttributes = orphanAttributes;
  return stats;
}

type SlugTable = "categories" | "tags" | "brands" | "attributes";

/**
 * Datele din WordPress pot avea slug-uri duplicate (ex. două atribute „pa_accesorii”
 * sau doi termeni „magenta” după importuri). În baza nouă slug-ul e unic, așa că
 * duplicatele primesc sufixul „-<wpId>”. Determinist: re-rularea dă aceleași slug-uri.
 */
export function createSlugAllocator(rows: { slug: string; wpId: number | null }[], label: string) {
  const owner = new Map(rows.map((r) => [r.slug, r.wpId]));
  return {
    slug(slug: string, wpId: number) {
      const cur = owner.get(slug);
      if (cur === undefined || cur === null || cur === wpId) {
        owner.set(slug, wpId);
        return slug;
      }
      const alt = `${slug}-${wpId}`;
      warn("Slug-uri duplicate (redenumite cu sufix)", `${label}: „${slug}” #${wpId} → „${alt}”`);
      owner.set(alt, wpId);
      return alt;
    },
  };
}

async function slugAllocator({ db }: Pick<Ctx, "db">, table: SlugTable) {
  const t = schema[table];
  const rows = await db.select({ slug: t.slug, wpId: t.wpId }).from(t);
  return createSlugAllocator(rows, table);
}

type MappedTable = "categories" | "tags" | "brands" | "products" | "productVariants" | "customers";

/** Map wpId → id local pentru o tabelă. */
export async function wpIdMap({ db }: Pick<Ctx, "db">, table: MappedTable) {
  const t = schema[table];
  const rows = await db.select({ id: t.id, wpId: t.wpId }).from(t).where(isNotNull(t.wpId));
  return new Map(rows.map((r) => [r.wpId as number, r.id]));
}
