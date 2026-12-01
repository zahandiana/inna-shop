/**
 * Structura URL-urilor — identică cu cea din WordPress, ca Google să nu vadă nicio schimbare:
 *   produs:    /shop/<categorie>/<produs>/
 *   categorie: /product-category/<categorie>/
 * (slash-ul final e activat global prin `trailingSlash: true` în next.config.ts)
 */
export const PRODUCT_BASE = "/shop";
export const CATEGORY_BASE = "/product-category";

export function productPath(slug: string, categorySlug?: string | null) {
  return `${PRODUCT_BASE}/${categorySlug ?? "produse"}/${slug}/`;
}

export function categoryPath(slug: string) {
  return `${CATEGORY_BASE}/${slug}/`;
}

export function contentPath(path: string) {
  return `/${path.replace(/^\/+|\/+$/g, "")}/`;
}

/** Pagina unei „lumi” (grup de categorii) — rută nouă, nu exista în WordPress. */
export function worldPath(key: string) {
  return `/colectii/${key}/`;
}
