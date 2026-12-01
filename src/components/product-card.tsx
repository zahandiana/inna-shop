import Link from "next/link";
import { QuickAdd } from "@/components/cart/add-to-cart";
import { formatPrice, mediaUrl, referencePrice } from "@/lib/format";
import { productBadges, unitPrice } from "@/lib/product-facts";
import type { ProductCardData } from "@/lib/queries";
import { productPath } from "@/lib/urls";

export function ProductCard({
  product,
  priority,
}: {
  product: ProductCardData;
  priority?: boolean;
}) {
  const img = product.images[0];
  const src = mediaUrl(img?.sourceUrl);
  const ref = referencePrice(product);
  const sale = ref !== null;
  const href = productPath(product.slug, product.primaryCategory?.slug);
  const out = product.stockStatus === "outofstock";
  const badges = productBadges(product.name);
  const perUnit = out ? null : unitPrice(product.price, product.name);

  return (
    <article className="group flex flex-col gap-3">
      <Link href={href} className="plate relative block aspect-square overflow-hidden p-[12%]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- imaginile vin de pe vechiul WordPress
          <img
            src={src}
            alt={img?.alt || product.name}
            loading={priority ? "eager" : "lazy"}
            className={`size-full object-contain mix-blend-multiply transition-transform duration-700 ease-[var(--ease-lab)] group-hover:scale-[1.04] ${out ? "opacity-50" : ""}`}
          />
        ) : null}
        <span className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {sale ? (
            <span className="capsule bg-glow text-ink px-2.5 py-1 text-xs font-semibold">
              −{Math.round((1 - Number(product.price) / Number(ref)) * 100)}%
            </span>
          ) : null}
          {badges.map((b) => (
            <span
              key={b}
              className="capsule text-ink-soft bg-mineral/90 px-2.5 py-1 text-xs font-medium backdrop-blur"
            >
              {b}
            </span>
          ))}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-1 px-1">
        {product.brand ? <p className="text-moss text-xs">{product.brand.name}</p> : null}
        <h3 className="line-clamp-2 text-[0.94rem] leading-snug font-normal">
          <Link href={href} className="hover:underline">
            {product.name}
          </Link>
        </h3>
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <div className="flex flex-col">
            {sale ? (
              <span
                className="tabular text-moss text-xs line-through"
                title="Cel mai mic preț din ultimele 30 de zile"
              >
                {formatPrice(ref)}
              </span>
            ) : null}
            <span className="tabular text-lg font-semibold tracking-tight">
              {out ? (
                <span className="text-moss text-sm font-normal">Stoc epuizat</span>
              ) : (
                formatPrice(product.price)
              )}
            </span>
            {perUnit ? <span className="tabular text-moss text-xs">{perUnit}</span> : null}
          </div>
          <QuickAdd
            productId={product.id}
            slug={product.slug}
            name={product.name}
            price={product.price}
            image={src}
            url={href}
            disabled={out || !product.price}
          />
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  if (!products.length) return null;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:gap-x-6 xl:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < 4} />
      ))}
    </div>
  );
}

export function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:gap-x-6 xl:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="plate aspect-square animate-pulse" />
          <div className="bg-mineral-deep h-3 w-1/3 rounded-full" />
          <div className="bg-mineral-deep h-4 w-4/5 rounded-full" />
        </div>
      ))}
    </div>
  );
}
