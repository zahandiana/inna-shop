/**
 * Categorii (cu ierarhie), etichete, branduri, atribute globale + termeni.
 */
import { eq, isNotNull } from "drizzle-orm";
import { schema } from "../../../src/db";
import type { Ctx, StepResult } from "../context";
import type { WcAttribute, WcAttributeTerm, WcBrand, WcCategory, WcTerm } from "../wc-types";
import { conflictUpdateAll, decodeEntities } from "../utils";

export async function taxonomies(ctx: Ctx): Promise<StepResult> {
  const { db, wp } = ctx;
  const stats: StepResult = {};

  // ── Categorii: pas 1 inserare, pas 2 părinți (după ce toate au ID local) ──
  const cats = await wp.all<WcCategory>("wc", "/products/categories");
  for (const c of cats) {
    await db
      .insert(schema.categories)
      .values({
        wpId: c.id,
        name: decodeEntities(c.name),
        slug: c.slug,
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
  for (const t of tags) {
    await db
      .insert(schema.tags)
      .values({ wpId: t.id, name: decodeEntities(t.name), slug: t.slug })
      .onConflictDoUpdate({ target: schema.tags.wpId, set: conflictUpdateAll(schema.tags) });
  }
  stats.tags = tags.length;

  // ── Branduri (WooCommerce Brands, inclus în WC ≥ 9.6) ──
  try {
    const brands = await wp.all<WcBrand>("wc", "/products/brands");
    for (const b of brands) {
      await db
        .insert(schema.brands)
        .values({
          wpId: b.id,
          name: decodeEntities(b.name),
          slug: b.slug,
          description: b.description || null,
          imageUrl: b.image?.src ?? null,
          wpRaw: b,
        })
        .onConflictDoUpdate({ target: schema.brands.wpId, set: conflictUpdateAll(schema.brands) });
    }
    stats.brands = brands.length;
  } catch (e) {
    console.warn(`  ⚠ Branduri indisponibile: ${(e as Error).message.split("\n")[0]}`);
  }

  // ── Atribute globale (pa_*) + termeni ──
  const attrs = (await wp.wc<WcAttribute[]>("/products/attributes")).data;
  let termCount = 0;
  let orphanAttributes = 0;
  for (const a of attrs) {
    const [row] = await db
      .insert(schema.attributes)
      .values({ wpId: a.id, name: a.name, slug: a.slug })
      .onConflictDoUpdate({
        target: schema.attributes.wpId,
        set: conflictUpdateAll(schema.attributes),
      })
      .returning({ id: schema.attributes.id });
    let terms: WcAttributeTerm[];
    try {
      terms = await wp.all<WcAttributeTerm>("wc", `/products/attributes/${a.id}/terms`);
    } catch (e) {
      // Atribut „orfan” (taxonomia pa_* nu mai e înregistrată — frecvent după importuri):
      // păstrăm atributul, fără termeni, și continuăm.
      if (!/HTTP 404|taxonomy_invalid/.test((e as Error).message)) throw e;
      console.warn(
        `  ⚠ Atributul „${a.name}” (#${a.id}, ${a.slug}) nu are taxonomie validă — sar peste termeni.`,
      );
      orphanAttributes++;
      continue;
    }
    for (const t of terms) {
      await db
        .insert(schema.attributeTerms)
        .values({
          wpId: t.id,
          attributeId: row.id,
          name: decodeEntities(t.name),
          slug: t.slug,
          menuOrder: t.menu_order ?? 0,
        })
        .onConflictDoUpdate({
          target: [schema.attributeTerms.attributeId, schema.attributeTerms.wpId],
          set: conflictUpdateAll(schema.attributeTerms),
        });
    }
    termCount += terms.length;
  }
  stats.attributes = attrs.length;
  stats.attributeTerms = termCount;
  if (orphanAttributes) stats.orphanAttributes = orphanAttributes;
  return stats;
}

type MappedTable = "categories" | "tags" | "brands" | "products" | "productVariants" | "customers";

/** Map wpId → id local pentru o tabelă. */
export async function wpIdMap({ db }: Pick<Ctx, "db">, table: MappedTable) {
  const t = schema[table];
  const rows = await db.select({ id: t.id, wpId: t.wpId }).from(t).where(isNotNull(t.wpId));
  return new Map(rows.map((r) => [r.wpId as number, r.id]));
}
