import Link from "next/link";
import { FilterPanel, type CategoryLink } from "@/components/filters/filter-panel";
import { MobileFilters, SortSelect } from "@/components/filters/listing-controls";
import { EmptyState, Pagination } from "@/components/listing";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import {
  buildUrl,
  filterParams,
  hasFilters,
  parseFilters,
  TAGS,
  type ListingFilters,
} from "@/lib/filters";
import { countLabel, formatPrice } from "@/lib/format";
import { getFacets, getListing, parseSort, type Scope } from "@/lib/queries";

type Crumb = { label: string; href?: string };

/** Pagină de listare comună (categorie, lume, căutare): filtre în stânga, produse în dreapta. */
export async function ListingView({
  title,
  description,
  crumbs,
  base,
  scope,
  searchParams,
  categoryTitle,
  categoryLinks,
  parentLink,
  extraKeep = {},
}: {
  title: React.ReactNode;
  description?: string | null;
  crumbs: Crumb[];
  base: string;
  scope: Scope;
  searchParams: Record<string, string | string[] | undefined>;
  categoryTitle: string;
  categoryLinks: CategoryLink[];
  parentLink?: { label: string; href: string };
  /** Parametri care trebuie păstrați la orice schimbare (ex. „q” la căutare). */
  extraKeep?: Record<string, string | undefined>;
}) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const sort = parseSort(searchParams.sort);
  const filters = parseFilters(searchParams);
  const [{ items, total, pages }, facets] = await Promise.all([
    getListing(scope, filters, { page, sort }),
    getFacets(scope, filters),
  ]);

  const sortParam = sort === "recomandate" ? undefined : sort;
  const keepForFilters = { ...extraKeep, sort: sortParam };
  const keepForSort = { ...extraKeep, ...filterParams(filters) };
  const panel = {
    base,
    filters,
    keep: keepForFilters,
    facets,
    categoryTitle,
    categoryLinks,
    parentLink,
  };
  const chips = activeChips(filters, facets.brands);

  return (
    <div className="grid gap-8 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10">
      <aside
        aria-label="Filtre"
        className="no-scrollbar sticky top-24 hidden h-[calc(100dvh-7rem)] overflow-y-auto pr-1 pb-10 lg:block"
      >
        <FilterPanel {...panel} />
      </aside>

      <div className="flex min-w-0 flex-col gap-6">
        <header className="flex flex-col gap-3">
          <nav aria-label="Navigare" className="text-moss text-sm">
            {crumbs.map((c, i) => (
              <span key={c.label}>
                {i > 0 ? <span className="px-2">/</span> : null}
                {c.href ? (
                  <Link href={c.href} className="hover:text-ink">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          <h1 className="text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.02] font-semibold">{title}</h1>
          {description ? <p className="text-moss max-w-2xl">{description}</p> : null}
        </header>

        <div className="border-lichen flex flex-col gap-3 border-y py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <MobileFilters {...panel} activeCount={chips.length} />
              <p className="tabular text-sm font-semibold">
                {countLabel(total, "produs", "produse")}
              </p>
            </div>
            <SortSelect base={base} current={sort} keep={keepForSort} />
          </div>

          {chips.length ? (
            <ul className="flex flex-wrap items-center gap-2" aria-label="Filtre active">
              {chips.map((c) => (
                <li key={c.key}>
                  <Link
                    href={buildUrl(base, { ...keepForFilters, ...filterParams(c.without) })}
                    scroll={false}
                    className="capsule bg-glow-soft hover:bg-ink hover:text-porcelain inline-flex h-8 items-center gap-2 pr-2.5 pl-3.5 text-sm transition-colors"
                    aria-label={`Elimină filtrul ${c.label}`}
                  >
                    {c.label}
                    <span aria-hidden className="text-base leading-none">
                      ×
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={buildUrl(base, keepForFilters)}
                  scroll={false}
                  className="text-moss hover:text-ink px-2 text-sm underline underline-offset-4"
                >
                  Șterge filtrele
                </Link>
              </li>
            </ul>
          ) : null}
        </div>

        {items.length ? (
          <ProductGrid products={items} />
        ) : (
          <EmptyState
            title={
              hasFilters(filters)
                ? "Niciun produs nu se potrivește filtrelor alese."
                : "Niciun produs aici momentan."
            }
          >
            {hasFilters(filters) ? (
              <Link
                href={buildUrl(base, keepForFilters)}
                className="capsule bg-ink text-porcelain inline-flex h-11 items-center px-5 text-sm"
              >
                Șterge filtrele
              </Link>
            ) : null}
          </EmptyState>
        )}
        <Pagination
          base={base}
          page={page}
          pages={pages}
          keep={{ ...keepForSort, sort: sortParam }}
        />
      </div>
    </div>
  );
}

/** Lista filtrelor active, fiecare cu starea filtrelor fără el (pentru linkul de ștergere). */
function activeChips(f: ListingFilters, brands: { name: string; slug: string }[]) {
  const chips: { key: string; label: string; without: ListingFilters }[] = [];
  const brandName = new Map(brands.map((b) => [b.slug, b.name]));
  for (const slug of f.brands)
    chips.push({
      key: `b-${slug}`,
      label: brandName.get(slug) ?? slug,
      without: { ...f, brands: f.brands.filter((b) => b !== slug) },
    });
  for (const t of f.tags)
    chips.push({
      key: `t-${t}`,
      label: TAGS.find((x) => x.key === t)?.label ?? t,
      without: { ...f, tags: f.tags.filter((x) => x !== t) },
    });
  if (f.priceMin || f.priceMax)
    chips.push({
      key: "price",
      label:
        f.priceMin && f.priceMax
          ? `${formatPrice(f.priceMin)} – ${formatPrice(f.priceMax)}`
          : f.priceMin
            ? `Peste ${formatPrice(f.priceMin)}`
            : `Sub ${formatPrice(f.priceMax)}`,
      without: { ...f, priceMin: undefined, priceMax: undefined },
    });
  if (f.inStock) chips.push({ key: "stock", label: "În stoc", without: { ...f, inStock: false } });
  if (f.sale) chips.push({ key: "sale", label: "La reducere", without: { ...f, sale: false } });
  return chips;
}

export function ListingSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10">
      <div className="hidden flex-col gap-2 lg:flex">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="bg-mineral-deep h-6 animate-pulse rounded-lg" />
        ))}
      </div>
      <div className="flex flex-col gap-8">
        <div className="bg-mineral-deep h-16 w-2/3 animate-pulse rounded-3xl" />
        <GridSkeleton />
      </div>
    </div>
  );
}
