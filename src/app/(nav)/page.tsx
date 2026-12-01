import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { CategoryTiles, TrustStrip } from "@/components/store-info";
import { countLabel, formatPrice, mediaUrl } from "@/lib/format";
import {
  getBestSellers,
  getCategoriesWithCounts,
  getLatestProducts,
  getListing,
  getTopBrands,
} from "@/lib/queries";
import { productPath, worldPath } from "@/lib/urls";
import { NEEDS, WORLDS, worldOfCategory } from "@/lib/worlds";

export default function HomePage() {
  return (
    <div className="flex flex-col gap-20">
      <div className="flex flex-col gap-4">
        <Banner />
        <Suspense fallback={<div className="h-24" />}>
          <TrustStrip />
        </Suspense>
      </div>

      <section aria-labelledby="categorii">
        <ShelfHeader
          id="categorii"
          title="Cumpără pe categorii"
          href="/cautare/"
          linkLabel="Caută în tot magazinul"
        />
        <Suspense
          fallback={<div className="bg-mineral-deep h-64 animate-pulse rounded-[1.75rem]" />}
        >
          <CategoryTiles />
        </Suspense>
      </section>

      <Suspense fallback={<ShelfSkeleton title="Cele mai vândute" />}>
        <BestSellers />
      </Suspense>

      {WORLDS.map((w) => (
        <Suspense key={w.key} fallback={<ShelfSkeleton title={w.name} />}>
          <Shelf worldKey={w.key} />
        </Suspense>
      ))}

      <section aria-labelledby="branduri">
        <h2 id="branduri" className="mb-6 text-2xl font-semibold sm:text-3xl">
          Branduri în magazin
        </h2>
        <Suspense fallback={null}>
          <Brands />
        </Suspense>
      </section>
    </div>
  );
}

function Banner() {
  return (
    <section className="bg-ink text-porcelain relative grid gap-8 overflow-hidden rounded-[var(--radius-tile)] p-7 sm:p-10 xl:grid-cols-[minmax(0,1fr)_22rem] xl:p-12">
      {/* Halou discret în colț — lumina „bioluminescentă” a brandului. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -right-32 size-[32rem] rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--color-glow) 0%, transparent 65%)" }}
      />
      <div className="relative flex flex-col justify-between gap-8">
        <div className="flex flex-col gap-4">
          <h1 className="focus-in max-w-[14ch] text-[clamp(2.4rem,4.6vw,4.25rem)] leading-[0.95] font-semibold">
            Produse naturale pentru fiecare zi
          </h1>
          <p className="text-porcelain/70 max-w-md text-lg">
            Alimente bio, suplimente, cosmetice naturale și detergenți ecologici, de la branduri
            alese.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-porcelain/60 text-sm">Căutate des</p>
          <ul className="flex flex-wrap gap-2">
            {NEEDS.map((n) => (
              <li key={n}>
                <Link
                  href={`/cautare/?q=${encodeURIComponent(n)}`}
                  className="capsule bg-ink-soft hover:bg-glow hover:text-ink inline-flex h-9 items-center px-4 text-sm transition-colors"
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

/** Trei produse reale, așezate pe plăci de porțelan în banner. */
async function Specimens() {
  await connection();
  const items = (await getLatestProducts(3).catch(() => [])).filter((p) => p.images[0]);
  if (!items.length) return null;
  return (
    <ul className="relative flex flex-col gap-2.5 max-xl:hidden">
      {items.map((p) => (
        <li key={p.id}>
          <Link
            href={productPath(p.slug, p.primaryCategory?.slug)}
            className="bg-porcelain text-ink flex items-center gap-4 rounded-[1.4rem] p-2.5 pr-5 transition-transform duration-500 ease-[var(--ease-lab)] hover:-translate-x-1"
          >
            <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaUrl(p.images[0].sourceUrl) ?? ""}
                alt=""
                className="size-16 object-contain mix-blend-multiply"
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

function ShelfHeader({
  id,
  title,
  meta,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  meta?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <header className="border-lichen mb-6 flex items-end justify-between gap-4 border-b pb-4">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={id} className="text-2xl font-semibold sm:text-3xl">
          {title}
        </h2>
        {meta ? <span className="tabular text-moss text-sm">{meta}</span> : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="capsule hover:bg-ink hover:text-porcelain inline-flex h-10 shrink-0 items-center px-4 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-lichen)] transition-colors"
        >
          <span className="sm:hidden">Vezi tot</span>
          <span className="max-sm:hidden">{linkLabel}</span>
        </Link>
      ) : null}
    </header>
  );
}

function ShelfSkeleton({ title }: { title: string }) {
  return (
    <section>
      <ShelfHeader id={`s-${title}`} title={title} />
      <GridSkeleton n={4} />
    </section>
  );
}

/** Un „raft” pe lume: cele mai noi 4 produse + link către toată lumea. */
async function Shelf({ worldKey }: { worldKey: string }) {
  await connection();
  const w = WORLDS.find((x) => x.key === worldKey)!;
  const cats = (await getCategoriesWithCounts()).filter(
    (c) => !c.parentId && worldOfCategory(c.slug).key === w.key && c.count > 0,
  );
  if (!cats.length) return null;
  const { items, total } = await getListing({ categoryIds: cats.map((c) => c.id) }, undefined, {
    page: 1,
    sort: "noutati",
    pageSize: 4,
  });
  if (!items.length) return null;
  return (
    <section aria-labelledby={`raft-${w.key}`}>
      <ShelfHeader
        id={`raft-${w.key}`}
        title={`Nou în ${w.name}`}
        meta={countLabel(total, "produs", "produse")}
        href={worldPath(w.key)}
        linkLabel={`Vezi tot din ${w.name}`}
      />
      <ProductGrid products={items} />
    </section>
  );
}

async function BestSellers() {
  await connection();
  const products = await getBestSellers(8);
  if (!products.length) return null;
  return (
    <section aria-labelledby="vandute">
      <ShelfHeader id="vandute" title="Cele mai vândute" />
      <ProductGrid products={products} />
    </section>
  );
}

async function Brands() {
  await connection();
  const brands = await getTopBrands(40);
  if (!brands.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {brands.map((b) => (
        <li key={b.slug}>
          <Link
            href={`/cautare/?q=${encodeURIComponent(b.name)}`}
            className="bg-porcelain hover:bg-ink hover:text-porcelain flex h-14 items-center justify-between gap-3 rounded-2xl px-4 shadow-[inset_0_0_0_1px_var(--color-lichen)] transition-colors"
          >
            <span className="truncate font-medium">{b.name}</span>
            <span className="tabular text-moss text-xs">{b.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
