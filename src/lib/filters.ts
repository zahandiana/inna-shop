/**
 * Filtrele de pe paginile de listare, în URL:
 *   ?brand=klar,sodasan&eticheta=ecologic&pret_min=10&pret_max=80&stoc=1&reducere=1&sort=…&page=…
 * Funcțiile de aici sunt pure (fără DB) — folosite și pe server, și în client.
 */

export type TagKey = "ecologic" | "vegan" | "fara-gluten" | "fara-zahar";

/** Etichete deduse din numele produsului (catalogul nu le are ca atribute). */
export const TAGS: { key: TagKey; label: string; pattern: string }[] = [
  {
    key: "ecologic",
    label: "Ecologic / Bio",
    pattern: "\\m(bio|ecologic|ecologica|ecologice|ecologici|organic)\\M",
  },
  { key: "vegan", label: "Vegan", pattern: "\\mvegan" },
  { key: "fara-gluten", label: "Fără gluten", pattern: "fara gluten" },
  { key: "fara-zahar", label: "Fără zahăr", pattern: "fara zahar" },
];

export type ListingFilters = {
  brands: string[];
  tags: TagKey[];
  priceMin?: number;
  priceMax?: number;
  inStock: boolean;
  sale: boolean;
};

type SP = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v.join(",") : (v ?? ""))
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function parseFilters(sp: SP): ListingFilters {
  const tagKeys = new Set(TAGS.map((t) => t.key));
  return {
    brands: list(sp.brand).slice(0, 30),
    tags: list(sp.eticheta).filter((t): t is TagKey => tagKeys.has(t as TagKey)),
    priceMin: num(sp.pret_min),
    priceMax: num(sp.pret_max),
    inStock: sp.stoc === "1",
    sale: sp.reducere === "1",
  };
}

export function hasFilters(f: ListingFilters) {
  return Boolean(
    f.brands.length || f.tags.length || f.priceMin || f.priceMax || f.inStock || f.sale,
  );
}

/** Parametrii URL pentru un set de filtre (fără pagină — orice schimbare de filtru o resetează). */
export function filterParams(f: ListingFilters): Record<string, string | undefined> {
  return {
    brand: f.brands.length ? f.brands.join(",") : undefined,
    eticheta: f.tags.length ? f.tags.join(",") : undefined,
    pret_min: f.priceMin ? String(f.priceMin) : undefined,
    pret_max: f.priceMax ? String(f.priceMax) : undefined,
    stoc: f.inStock ? "1" : undefined,
    reducere: f.sale ? "1" : undefined,
  };
}

export function buildUrl(base: string, params: Record<string, string | number | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (k === "page" && Number(v) === 1) continue;
    if (k === "sort" && v === "recomandate") continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString().replace(/%2C/g, ",");
  return qs ? `${base}?${qs}` : base;
}
