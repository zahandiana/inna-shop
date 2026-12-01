import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { AddToCart } from "@/components/cart/add-to-cart";
import { ProductGrid } from "@/components/product-card";
import { ProductGallery } from "@/components/product-gallery";
import { formatPrice, mediaUrl, referencePrice } from "@/lib/format";
import { parseQuantity, productBadges, unitPrice } from "@/lib/product-facts";
import { getProductBySlug, getRelatedProducts, getStoreFacts } from "@/lib/queries";
import { categoryPath, productPath } from "@/lib/urls";
import { worldOfCategory } from "@/lib/worlds";

type Props = PageProps<"/shop/[category]/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return {};
  const image = mediaUrl(p.images[0]?.sourceUrl);
  return {
    title: p.seo?.title ?? p.name,
    description: p.seo?.description ?? undefined,
    alternates: { canonical: productPath(p.slug, p.primaryCategory?.slug) },
    openGraph: image ? { images: [image] } : undefined,
  };
}

export default function ProductPage({ params }: Props) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <Product params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="plate aspect-square animate-pulse" />
      <div className="bg-mineral-deep h-96 animate-pulse rounded-[var(--radius-tile)]" />
    </div>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const { category, slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) notFound();

  // Dacă produsul e accesat printr-o categorie greșită, trimitem la URL-ul canonic.
  const canonicalCat = p.primaryCategory?.slug ?? "produse";
  if (category !== canonicalCat) permanentRedirect(productPath(p.slug, canonicalCat));

  const [related, facts] = await Promise.all([
    getRelatedProducts(p.id, p.primaryCategory?.id ?? null),
    getStoreFacts().catch(() => null),
  ]);
  const qty = parseQuantity(p.name);
  const perUnit = unitPrice(p.price, p.name);
  const badges = productBadges(p.name);
  const url = productPath(p.slug, canonicalCat);
  const images = p.images.map((i) => ({ src: mediaUrl(i.sourceUrl) ?? "", alt: i.alt }));
  const ref = referencePrice(p);
  const sale = ref !== null;
  const out = p.stockStatus === "outofstock";
  const specs = p.attributes.filter((a) => a.visible && a.options.length);
  const world = p.primaryCategory ? worldOfCategory(p.primaryCategory.slug) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku ?? undefined,
    gtin13: p.sku && /^\d{13}$/.test(p.sku) ? p.sku : undefined,
    image: images.map((i) => i.src),
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "RON",
      price: p.price ?? undefined,
      availability: out ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    },
  };

  return (
    <div className="flex flex-col gap-24 pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <article className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <ProductGallery images={images} name={p.name} />

        <div className="lg:sticky lg:top-40 lg:self-start">
          <div className="flex flex-col gap-6">
            <nav aria-label="Navigare" className="text-moss text-sm">
              <Link href="/" className="hover:text-ink">
                Acasă
              </Link>
              {world ? (
                <>
                  <span className="px-2">/</span>
                  <span>{world.name}</span>
                </>
              ) : null}
              {p.primaryCategory ? (
                <>
                  <span className="px-2">/</span>
                  <Link href={categoryPath(p.primaryCategory.slug)} className="hover:text-ink">
                    {p.primaryCategory.name}
                  </Link>
                </>
              ) : null}
            </nav>

            <div className="flex flex-col gap-3">
              {p.brand ? (
                <Link
                  href={`/cautare/?q=${encodeURIComponent(p.brand.name)}`}
                  className="text-moss hover:text-ink w-fit text-base font-medium"
                >
                  {p.brand.name}
                </Link>
              ) : null}
              <h1 className="text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.02] font-semibold">
                {p.name}
              </h1>
            </div>

            {badges.length || qty ? (
              <ul className="flex flex-wrap gap-1.5">
                {qty ? (
                  <li className="capsule bg-porcelain px-3 py-1 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]">
                    {qty.label}
                  </li>
                ) : null}
                {badges.map((b) => (
                  <li key={b} className="capsule bg-glow-soft text-ink px-3 py-1 text-sm">
                    {b}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
              <span className="tabular text-5xl font-semibold tracking-tight">
                {formatPrice(p.price)}
              </span>
              {sale ? (
                <span className="tabular text-moss pb-1.5 text-lg line-through">
                  {formatPrice(ref)}
                </span>
              ) : null}
              {perUnit ? <span className="tabular text-moss w-full text-sm">{perUnit}</span> : null}
              {sale ? (
                <span className="text-moss w-full text-xs">
                  Prețul tăiat este cel mai mic preț din ultimele 30 de zile înainte de reducere.
                </span>
              ) : null}
            </div>

            <p className="flex items-center gap-2.5 text-sm">
              {out ? (
                <span className="bg-moss/50 size-2 rounded-full" aria-hidden />
              ) : (
                <span className="live-dot" aria-hidden />
              )}
              {out
                ? "Stoc epuizat"
                : p.stockStatus === "onbackorder"
                  ? "Disponibil la comandă"
                  : "În stoc"}
              {p.manageStock &&
              p.stockQuantity !== null &&
              p.stockQuantity > 0 &&
              p.stockQuantity <= 5 ? (
                <span className="text-moss">(au rămas {p.stockQuantity})</span>
              ) : null}
            </p>

            <AddToCart
              productId={p.id}
              slug={p.slug}
              name={p.name}
              price={p.price}
              image={images[0]?.src ?? null}
              url={url}
              disabled={out || !p.price}
            />

            {p.shortDescription ? (
              <div
                className="prose prose-sm text-moss max-w-none"
                dangerouslySetInnerHTML={{ __html: p.shortDescription }}
              />
            ) : null}

            {p.sku ? (
              <p className="text-moss text-sm">
                Cod produs <span className="tabular text-ink">{p.sku}</span>
              </p>
            ) : null}
          </div>
        </div>
      </article>

      <section className="max-w-4xl">
        <h2 className="sr-only">Detalii produs</h2>
        <div className="border-lichen divide-lichen divide-y border-y">
          {p.description ? (
            <Detail title="Descriere" open>
              <div
                className="prose prose-lg prose-headings:font-semibold prose-headings:tracking-tight prose-a:decoration-glow max-w-[68ch]"
                dangerouslySetInnerHTML={{ __html: p.description }}
              />
            </Detail>
          ) : null}
          {specs.length ? (
            <Detail title="Specificații" open={!p.description}>
              <dl className="divide-lichen/70 max-w-2xl divide-y">
                {specs.map((s) => (
                  <div
                    key={s.name}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 py-3"
                  >
                    <dt className="text-moss text-sm">{s.name}</dt>
                    <dd className="text-sm">{s.options.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            </Detail>
          ) : null}
          <Detail title="Plată și retur">
            <ul className="text-moss flex max-w-[60ch] flex-col gap-2">
              {facts?.gateways.length ? (
                <li>Poți plăti prin: {facts.gateways.map((g) => g.title).join(", ")}.</li>
              ) : null}
              <li>Primești factură fiscală pentru fiecare comandă.</li>
              <li>
                Ai 14 zile de la livrare să te răzgândești, în condițiile legii. Produsele
                desigilate care nu pot fi returnate din motive de igienă sau sănătate sunt excepții.
              </li>
            </ul>
          </Detail>
        </div>
      </section>

      {related.length ? (
        <section aria-labelledby="similare">
          <h2 id="similare" className="mb-8 text-3xl font-semibold">
            Din aceeași categorie
          </h2>
          <ProductGrid products={related} />
        </section>
      ) : null}
    </div>
  );
}

function Detail({
  title,
  open,
  children,
}: {
  title: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group py-2">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl py-4 text-2xl font-semibold tracking-tight [&::-webkit-details-marker]:hidden">
        {title}
        <span
          aria-hidden
          className="capsule bg-porcelain grid size-10 place-items-center text-xl font-normal transition-transform duration-300 group-open:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  );
}
