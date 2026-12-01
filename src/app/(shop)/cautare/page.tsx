import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListingSkeleton, ListingView } from "@/components/listing-view";
import { SearchBox } from "@/components/search-box";
import { parseFilters } from "@/lib/filters";
import { getScopeCategories } from "@/lib/queries";
import { categoryPath } from "@/lib/urls";
import { NEEDS } from "@/lib/worlds";

export const metadata: Metadata = {
  title: "Caută",
  robots: { index: false },
};

export default function SearchPage({ searchParams }: PageProps<"/cautare">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Results searchParams={searchParams} />
    </Suspense>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/cautare">, "searchParams">) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);

  if (!q) {
    return (
      <section className="flex max-w-3xl flex-col gap-6 pt-4">
        <h1 className="text-4xl font-semibold">Ce cauți?</h1>
        <SearchBox size="xl" placeholder="Caută produse, branduri, ingrediente" autoFocus />
        <Suggestions />
      </section>
    );
  }

  const scope = { q };
  const cats = await getScopeCategories(scope, parseFilters(sp));

  return (
    <ListingView
      title={<>Rezultate pentru „{q}”</>}
      crumbs={[{ label: "Acasă", href: "/" }, { label: "Căutare" }]}
      base="/cautare/"
      scope={scope}
      searchParams={sp}
      extraKeep={{ q }}
      categoryTitle="Categorii"
      categoryLinks={cats.map((c) => ({
        name: c.name,
        href: categoryPath(c.slug),
        count: c.count,
      }))}
    />
  );
}

function Suggestions() {
  return (
    <ul className="flex flex-wrap gap-2">
      {NEEDS.map((n) => (
        <li key={n}>
          <Link
            href={`/cautare/?q=${encodeURIComponent(n)}`}
            className="capsule bg-porcelain hover:bg-ink hover:text-porcelain inline-flex h-10 items-center px-4 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]"
          >
            {n}
          </Link>
        </li>
      ))}
    </ul>
  );
}
