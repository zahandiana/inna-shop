import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { formatPrice, isOnSale, mediaUrl } from "@/lib/format";
import { getProductBySlug } from "@/lib/queries";
import { categoryPath, productPath } from "@/lib/urls";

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
    <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-neutral-100" />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const { category, slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) notFound();

  // Dacă produsul e accesat printr-o categorie greșită, trimitem la URL-ul canonic.
  const canonicalCat = p.primaryCategory?.slug ?? "produse";
  if (category !== canonicalCat) permanentRedirect(productPath(p.slug, canonicalCat));

  const sale = isOnSale(p);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku ?? undefined,
    image: p.images.map((i) => mediaUrl(i.sourceUrl)),
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "RON",
      price: p.price ?? undefined,
      availability:
        p.stockStatus === "outofstock"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
    },
  };

  return (
    <article className="grid gap-8 md:grid-cols-2">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="flex flex-col gap-3">
        {p.images.map((img, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- imaginile vin încă de pe WordPress
          <img
            key={img.id}
            src={mediaUrl(img.sourceUrl) ?? ""}
            alt={img.alt || p.name}
            loading={i === 0 ? "eager" : "lazy"}
            className="w-full rounded-lg bg-neutral-50 object-contain"
          />
        ))}
      </div>

      <div className="flex flex-col gap-4">
        {p.primaryCategory ? (
          <Link
            href={categoryPath(p.primaryCategory.slug)}
            className="text-sm text-neutral-500 hover:underline"
          >
            {p.primaryCategory.name}
          </Link>
        ) : null}
        <h1 className="text-3xl font-semibold">{p.name}</h1>
        {p.brand ? <p className="text-sm">Brand: {p.brand.name}</p> : null}
        <div className="flex items-baseline gap-3">
          <span className="text-2xl font-bold">{formatPrice(p.price)}</span>
          {sale ? (
            <span className="text-neutral-500 line-through">{formatPrice(p.regularPrice)}</span>
          ) : null}
        </div>
        <p className="text-sm">
          {p.stockStatus === "outofstock" ? "Stoc epuizat" : "În stoc"}
          {p.sku ? <span className="text-neutral-500"> · Cod: {p.sku}</span> : null}
        </p>

        {p.variants.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {p.variants.map((v) => (
              <li key={v.id} className="flex justify-between border-b py-1">
                <span>{v.attributes.map((a) => a.option).join(" / ")}</span>
                <span>{formatPrice(v.price)}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {p.shortDescription ? (
          <div
            className="prose max-w-none"
            dangerouslySetInnerHTML={{ __html: p.shortDescription }}
          />
        ) : null}
        {p.description ? (
          <section>
            <h2 className="mb-2 text-lg font-semibold">Descriere</h2>
            <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: p.description }} />
          </section>
        ) : null}
      </div>
    </article>
  );
}
