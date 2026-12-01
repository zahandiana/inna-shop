import { appendFileSync, writeFileSync } from "node:fs";
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Address, SeoMeta } from "../../src/db/schema";
import type { WcAddress, WcMeta } from "./wc-types";

/** `onConflictDoUpdate({ set })` cu toate coloanele din `excluded`, mai puțin cele date. */
export function conflictUpdateAll<T extends PgTable>(
  table: T,
  except: (keyof T["_"]["columns"])[] = [],
) {
  const cols = getTableColumns(table);
  const skip = new Set<string>(["id", "createdAt", ...(except as string[])]);
  const set: Record<string, SQL> = {};
  for (const [key, col] of Object.entries(cols)) {
    if (skip.has(key)) continue;
    set[key] = sql.raw(`excluded."${col.name}"`);
  }
  return set;
}

/** „12.50” → „12.50”; „” / null → null */
export function money(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n.toFixed(2) : null;
}

export function date(v: string | null | undefined): Date | null {
  if (!v) return null;
  // Câmpurile *_gmt din WooCommerce nu au sufix de fus orar.
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : v + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
}

export function emptyToNull<T>(v: T | "" | null | undefined): T | null {
  return v === "" || v === undefined ? null : v;
}

export function address(a: WcAddress | undefined): Address | null {
  if (!a) return null;
  const out: Address = {
    firstName: a.first_name || undefined,
    lastName: a.last_name || undefined,
    company: a.company || undefined,
    address1: a.address_1 || undefined,
    address2: a.address_2 || undefined,
    city: a.city || undefined,
    state: a.state || undefined,
    postcode: a.postcode || undefined,
    country: a.country || undefined,
    email: a.email || undefined,
    phone: a.phone || undefined,
  };
  return Object.values(out).some(Boolean) ? out : null;
}

/** Calea dintr-un URL, normalizată: „/shop/cafea/x” (fără slash final, decodată). */
export function pathOf(url: string): string {
  try {
    const p = decodeURI(new URL(url).pathname).replace(/\/+$/, "");
    return p || "/";
  } catch {
    return url;
  }
}

/** SEO din Yoast / Rank Math / All in One, dacă există; altfel undefined. */
export function extractSeo(meta: WcMeta[] = [], yoast?: Record<string, unknown>): SeoMeta | null {
  const m = new Map(meta.map((x) => [x.key, x.value]));
  const str = (k: string) => (typeof m.get(k) === "string" ? (m.get(k) as string) : undefined);
  const seo: SeoMeta = {
    title:
      (yoast?.title as string | undefined) ??
      str("_yoast_wpseo_title") ??
      str("rank_math_title") ??
      str("_aioseo_title"),
    description:
      (yoast?.description as string | undefined) ??
      str("_yoast_wpseo_metadesc") ??
      str("rank_math_description") ??
      str("_aioseo_description"),
    canonical: str("_yoast_wpseo_canonical") ?? str("rank_math_canonical_url"),
  };
  return Object.values(seo).some(Boolean) ? seo : null;
}

/** Decodează entitățile HTML simple din titluri (&#038; → &). */
export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

/**
 * Rescrie URL-urile absolute către vechiul WordPress:
 * - wp-content/uploads → /uploads (imaginile descărcate local)
 * - restul linkurilor interne → relative
 */
export function rewriteWpUrls(html: string | null | undefined, wpUrl: string): string | null {
  if (!html) return null;
  const host = wpUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const origin = new RegExp(`https?:(?:\\\\?/){2}(?:www\\.)?${escapeRe(host)}`, "g");
  return html
    .replace(new RegExp(`${origin.source}/wp-content/uploads/`, "g"), "/uploads/")
    .replace(origin, "");
}

export function uploadsLocalPath(sourceUrl: string): string | null {
  const m = /\/wp-content\/uploads\/(.+)$/.exec(new URL(sourceUrl).pathname);
  return m ? "/uploads/" + decodeURIComponent(m[1]) : null;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function uniqueBy<T, K>(items: T[], key: (item: T) => K): T[] {
  const seen = new Set<K>();
  return items.filter((i) => {
    const k = key(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Rulează `fn` peste elemente cu concurență limitată. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

export class Progress {
  private n = 0;
  private last = Date.now();
  constructor(
    private readonly label: string,
    private readonly total?: number,
  ) {}
  tick(by = 1) {
    this.n += by;
    if (Date.now() - this.last > 2000 || this.n === this.total) {
      this.last = Date.now();
      console.log(`  ${this.label}: ${this.n}${this.total ? `/${this.total}` : ""}`);
    }
  }
  get count() {
    return this.n;
  }
}

/* ───────────── Avertismente: în fișier complet, pe ecran doar rezumat ───────────── */

export const WARNINGS_FILE = "migration-warnings.log";
const warnings = new Map<string, string[]>();

export function resetWarnings() {
  writeFileSync(WARNINGS_FILE, `# Avertismente migrare — ${new Date().toISOString()}\n`);
  warnings.clear();
}

/** Înregistrează un avertisment (grupat pe tip). */
export function warn(kind: string, message: string) {
  const list = warnings.get(kind) ?? [];
  list.push(message);
  warnings.set(kind, list);
  try {
    appendFileSync(WARNINGS_FILE, `[${kind}] ${message}\n`);
  } catch {
    /* scrierea în fișier nu trebuie să oprească migrarea */
  }
}

/** Afișează rezumatul avertismentelor din pasul curent și le golește. */
export function flushWarnings() {
  for (const [kind, list] of warnings) {
    console.warn(`  ⚠ ${kind}: ${list.length}`);
    for (const m of list.slice(0, 3)) console.warn(`     · ${m}`);
    if (list.length > 3) console.warn(`     · … detalii în ${WARNINGS_FILE}`);
  }
  warnings.clear();
}
