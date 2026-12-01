import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, Pagination, SortBar } from "@/components/listing";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { SearchBox } from "@/components/search-box";
import { parseSort, searchProducts } from "@/lib/queries";
import { NEEDS } from "@/lib/worlds";

export const metadata: Metadata = {
  title: "Caută",
  robots: { index: false },
};

const nf = new Intl.NumberFormat("ro-RO");

export default function SearchPage({ searchParams }: PageProps<"/cautare">) {
  return (
    <div className="flex flex-col gap-10 pt-6">
      <div className="max-w-3xl">
        <Suspense fallback={<div className="h-16 sm:h-[4.5rem]" />}>
          <SearchBox size="xl" placeholder="Caută produse, branduri, ingrediente" />
        </Suspense>
      </div>
      <Suspense fallback={<GridSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/cautare">, "searchParams">) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp.sort);

  if (!q) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold">Ce cauți?</h1>
        <Suggestions />
      </section>
    );
  }

  const { items, total, pages } = await searchProducts(q, page, sort);

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(2rem,4.5vw,3.75rem)] leading-none font-semibold">„{q}”</h1>
        <p className="tabular text-moss">
          <span className="text-ink text-2xl font-semibold">{nf.format(total)}</span>{" "}
          {total === 1 ? "rezultat" : "rezultate"}
        </p>
      </header>
      {items.length ? (
        <>
          <div className="border-lichen border-y py-4">
            <SortBar base="/cautare/" current={sort} keep={{ q }} />
          </div>
          <ProductGrid products={items} />
          <Pagination base="/cautare/" page={page} pages={pages} keep={{ q, sort }} />
        </>
      ) : (
        <EmptyState title="Nu am găsit produse pentru această căutare.">
          <p className="text-moss">
            Încearcă un cuvânt mai scurt, numele brandului sau unul dintre ingredientele căutate
            des:
          </p>
          <Suggestions />
        </EmptyState>
      )}
    </section>
  );
}

function Suggestions() {
  return (
    <ul className="flex flex-wrap gap-2">
      {NEEDS.map((n) => (
        <li key={n}>
          <Link
            href={`/cautare/?q=${encodeURIComponent(n)}`}
            className="capsule bg-mineral hover:bg-ink hover:text-porcelain inline-flex h-10 items-center px-4 text-sm"
          >
            {n}
          </Link>
        </li>
      ))}
    </ul>
  );
}
