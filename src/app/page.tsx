import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { SearchBox } from "@/components/search-box";
import { formatPrice, mediaUrl } from "@/lib/format";
import {
  countProductsInCategories,
  getCategoriesWithCounts,
  getLatestProducts,
  getTopBrands,
} from "@/lib/queries";
import { categoryPath, productPath } from "@/lib/urls";
import { NEEDS, WORLDS } from "@/lib/worlds";

const nf = new Intl.NumberFormat("ro-RO");

export default function HomePage() {
  return (
    <>
      <Hero />
      <section aria-labelledby="lumi" className="mt-24 sm:mt-32">
        <h2 id="lumi" className="sr-only">
          Lumile magazinului
        </h2>
        <Suspense
          fallback={
            <div className="bg-mineral-deep h-[36rem] animate-pulse rounded-[var(--radius-tile)]" />
          }
        >
          <Worlds />
        </Suspense>
      </section>

      <section aria-labelledby="noi" className="mt-24 sm:mt-32">
        <h2 id="noi" className="mb-8 text-3xl font-semibold sm:text-4xl">
          Adăugate recent
        </h2>
        <Suspense fallback={<GridSkeleton />}>
          <Latest />
        </Suspense>
      </section>

      <section aria-labelledby="branduri" className="mt-24 sm:mt-32">
        <h2 id="branduri" className="mb-8 text-3xl font-semibold sm:text-4xl">
          Branduri în magazin
        </h2>
        <Suspense fallback={null}>
          <Brands />
        </Suspense>
      </section>
    </>
  );
}

function Hero() {
  return (
    <section className="grid gap-10 pt-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16 lg:pt-14">
      <div className="flex flex-col gap-8">
        <h1 className="focus-in text-[clamp(2.75rem,7.4vw,7.25rem)] leading-[0.92] font-semibold">
          Produse naturale pentru cămară, sănătate și casă
        </h1>
        <div className="flex max-w-3xl flex-col gap-4">
          <Suspense fallback={<div className="h-16 sm:h-[4.5rem]" />}>
            <SearchBox size="xl" placeholder="Ce cauți azi? Magneziu, cafea boabe, detergent…" />
          </Suspense>
          <ul className="flex flex-wrap gap-2" aria-label="Căutări frecvente">
            {NEEDS.map((n) => (
              <li key={n}>
                <Link
                  href={`/cautare/?q=${encodeURIComponent(n)}`}
                  className="capsule text-ink/85 hover:bg-porcelain inline-flex h-9 items-center px-4 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] transition-colors"
                >
                  {n}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Suspense fallback={null}>
        <Specimens />
      </Suspense>
    </section>
  );
}

/** Trei produse reale, așezate ca niște specimene pe plăci de porțelan. */
async function Specimens() {
  await connection();
  const items = (await getLatestProducts(3).catch(() => [])).filter((p) => p.images[0]);
  if (!items.length) return null;
  const offsets = ["lg:translate-x-10", "lg:-translate-x-2", "lg:translate-x-16"];
  return (
    <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {items.map((p, i) => (
        <li key={p.id} className={`shrink-0 snap-start ${offsets[i]}`}>
          <Link
            href={productPath(p.slug, p.primaryCategory?.slug)}
            className="plate group flex w-72 items-center gap-4 p-3 pr-5 transition-transform duration-500 ease-[var(--ease-lab)] hover:-translate-y-1"
          >
            <span className="bg-porcelain grid size-24 shrink-0 place-items-center rounded-[1.25rem]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaUrl(p.images[0].sourceUrl) ?? ""}
                alt=""
                className="size-20 object-contain mix-blend-multiply"
              />
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="line-clamp-2 text-sm leading-snug">{p.name}</span>
              <span className="tabular font-semibold">{formatPrice(p.price)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Worlds() {
  await connection();
  const [cats, counts] = await Promise.all([
    getCategoriesWithCounts(),
    Promise.all(WORLDS.map((w) => countProductsInCategories(w.categorySlugs))),
  ]);
  const bySlug = new Map(cats.map((c) => [c.slug, c]));

  // Zigzag: lățimi alternante, rânduri de înălțime egală.
  const layout = [
    "bg-ink text-porcelain lg:col-span-7",
    "bg-porcelain lg:col-span-5",
    "bg-porcelain lg:col-span-5",
    "bg-glow-soft lg:col-span-7",
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-12 lg:gap-4">
      {WORLDS.map((w, i) => {
        const dark = i === 0;
        const list = w.categorySlugs
          .map((s) => bySlug.get(s))
          .filter((c): c is NonNullable<typeof c> => !!c && c.count > 0);
        return (
          <article
            key={w.key}
            className={`flex min-h-[19rem] flex-col gap-6 rounded-[var(--radius-tile)] p-7 sm:p-9 ${layout[i]} ${
              dark ? "" : "shadow-[inset_0_0_0_1px_var(--color-lichen)]"
            }`}
          >
            <header className="flex items-start justify-between gap-6">
              <h3 className="text-[clamp(2.5rem,5vw,4.5rem)] leading-none font-semibold">
                {w.name}
              </h3>
              <p className={`tabular pt-2 text-right text-sm ${dark ? "text-glow" : "text-moss"}`}>
                <span className="block text-2xl font-semibold">{nf.format(counts[i])}</span>
                produse
              </p>
            </header>
            <p className={`max-w-md ${dark ? "text-porcelain/70" : "text-moss"}`}>
              {w.description}
            </p>
            <ul className="mt-auto flex flex-wrap gap-2">
              {list.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={categoryPath(c.slug)}
                    className={`capsule inline-flex h-10 items-center gap-2 px-4 text-sm transition-colors ${
                      dark
                        ? "bg-ink-soft hover:bg-glow hover:text-ink"
                        : "bg-mineral hover:bg-ink hover:text-porcelain"
                    }`}
                  >
                    {c.name}
                    <span className="tabular opacity-60">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

async function Latest() {
  await connection();
  const products = await getLatestProducts(8);
  return <ProductGrid products={products} />;
}

async function Brands() {
  await connection();
  const brands = await getTopBrands(36);
  if (!brands.length) return null;
  return (
    <ul className="flex flex-wrap items-baseline gap-x-7 gap-y-3">
      {brands.map((b) => (
        <li key={b.slug}>
          <Link
            href={`/cautare/?q=${encodeURIComponent(b.name)}`}
            className="hover:text-ink text-ink/80 decoration-glow text-2xl font-medium tracking-tight decoration-2 underline-offset-8 hover:underline sm:text-3xl"
          >
            {b.name}
            <sup className="tabular text-moss ml-1 text-xs font-normal">{b.count}</sup>
          </Link>
        </li>
      ))}
    </ul>
  );
}
