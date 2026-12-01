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

export function isOnSale(p: { price: string | null; regularPrice: string | null }) {
  return !!p.price && !!p.regularPrice && Number(p.price) < Number(p.regularPrice);
}
