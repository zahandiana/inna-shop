const priceFormatter = new Intl.NumberFormat("ro-RO", {
  style: "currency",
  currency: "RON",
  minimumFractionDigits: 2,
});

/** „41.06” → „41,06 RON” */
export function formatPrice(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? priceFormatter.format(n) : null;
}

/**
 * URL-ul unei imagini din WordPress.
 * - NEXT_PUBLIC_MEDIA_SOURCE=wp (implicit): servește direct de pe vechiul site (cât timp e online)
 * - NEXT_PUBLIC_MEDIA_SOURCE=local: din /uploads (după `npm run migrate -- media --download-media`)
 */
export function mediaUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  if (process.env.NEXT_PUBLIC_MEDIA_SOURCE !== "local") return src;
  const m = /\/wp-content\/uploads\/(.+)$/.exec(src);
  return m ? `/uploads/${m[1]}` : src;
}

/**
 * Prețul tăiat afișat la o reducere: prețul de referință (cel mai mic din ultimele 30 de zile),
 * dacă există; altfel prețul întreg. Întoarce null dacă nu e reducere.
 */
export function referencePrice(p: {
  price: string | null;
  regularPrice: string | null;
  refPrice?: string | null;
}): string | null {
  const ref = p.refPrice ?? p.regularPrice;
  return p.price && ref && Number(p.price) < Number(ref) ? ref : null;
}

export function isOnSale(p: {
  price: string | null;
  regularPrice: string | null;
  refPrice?: string | null;
}) {
  return referencePrice(p) !== null;
}

const intFormatter = new Intl.NumberFormat("ro-RO");

/**
 * Număr + substantiv cu acordul din română: „1 produs”, „11 produse”, „23 de produse”.
 * „de” apare când ultimele două cifre sunt 0 sau ≥ 20.
 */
export function countLabel(n: number, one: string, many: string) {
  if (n === 1) return `1 ${one}`;
  const lastTwo = n % 100;
  const de = n !== 0 && (lastTwo === 0 || lastTwo >= 20) ? "de " : "";
  return `${intFormatter.format(n)} ${de}${many}`;
}
