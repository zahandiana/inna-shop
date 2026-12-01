import Link from "next/link";
import { formatPrice, isOnSale, mediaUrl } from "@/lib/format";
import type { ProductCardData } from "@/lib/queries";
import { productPath } from "@/lib/urls";

export function ProductCard({ product }: { product: ProductCardData }) {
  const img = product.images[0];
  const src = mediaUrl(img?.sourceUrl);
  const sale = isOnSale(product);

  return (
    <Link
      href={productPath(product.slug, product.primaryCategory?.slug)}
      className="group flex flex-col gap-2 rounded-lg border border-neutral-200 p-3 transition hover:shadow-md"
    >
      <div className="relative aspect-square overflow-hidden rounded-md bg-neutral-50">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- imaginile vin încă de pe WordPress
          <img
            src={src}
            alt={img?.alt || product.name}
            loading="lazy"
            className="h-full w-full object-contain transition group-hover:scale-105"
          />
        ) : null}
        {sale ? (
          <span className="absolute top-2 left-2 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
            Reducere
          </span>
        ) : null}
      </div>
      <h3 className="line-clamp-2 text-sm font-medium">{product.name}</h3>
      <div className="mt-auto flex items-baseline gap-2">
        <span className="font-semibold">{formatPrice(product.price)}</span>
        {sale ? (
          <span className="text-sm text-neutral-500 line-through">
            {formatPrice(product.regularPrice)}
          </span>
        ) : null}
      </div>
      {product.stockStatus === "outofstock" ? (
        <span className="text-xs text-neutral-500">Stoc epuizat</span>
      ) : null}
    </Link>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  if (!products.length) return <p className="text-neutral-500">Niciun produs momentan.</p>;
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}

export function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="aspect-[3/4] animate-pulse rounded-lg bg-neutral-100" />
      ))}
    </div>
  );
}
