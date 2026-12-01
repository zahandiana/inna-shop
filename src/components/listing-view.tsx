import Link from "next/link";
import { EmptyState, Pagination, SortBar, withParams } from "@/components/listing";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { getListing, getListingBrands, parseSort } from "@/lib/queries";

const nf = new Intl.NumberFormat("ro-RO");

type Crumb = { label: string; href?: string };

/** Pagină de listare comună: categorie sau lume (grup de categorii). */
export async function ListingView({
  title,
  description,
  crumbs,
  base,
  categoryIds,
  searchParams,
  chips,
}: {
  title: string;
  description?: string | null;
  crumbs: Crumb[];
  base: string;
  categoryIds: number[];
  searchParams: Record<string, string | string[] | undefined>;
  chips?: { label: string; href: string; count?: number }[];
}) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const sort = parseSort(searchParams.sort);
  const brand = typeof searchParams.brand === "string" ? searchParams.brand : undefined;
  const [{ items, total, pages }, brands] = await Promise.all([
    getListing(categoryIds, { page, sort, brand }),
    getListingBrands(categoryIds),
  ]);
  const activeBrand = brands.find((b) => b.slug === brand);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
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
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h1 className="max-w-4xl text-[clamp(2.25rem,4.5vw,4rem)] leading-[0.98] font-semibold">
            {title}
          </h1>
          <p className="tabular text-moss pb-1">
            <span className="text-ink text-xl font-semibold">{nf.format(total)}</span>{" "}
            {total === 1 ? "produs" : "produse"}
            {activeBrand ? ` de la ${activeBrand.name}` : ""}
          </p>
        </div>
        {description ? <p className="text-moss max-w-2xl">{description}</p> : null}
      </header>

      {chips?.length ? (
        <ul className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className="capsule bg-porcelain hover:bg-ink hover:text-porcelain inline-flex h-10 items-center gap-2 px-4 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] transition-colors"
              >
                {c.label}
                {c.count !== undefined ? (
                  <span className="tabular opacity-55">{c.count}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="bg-porcelain flex flex-col gap-3 rounded-[1.5rem] p-2 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
        <SortBar base={base} current={sort} keep={{ brand }} />
        {brands.length > 1 ? (
          <nav
            aria-label="Filtrează după brand"
            className="border-lichen/70 no-scrollbar flex flex-wrap gap-1.5 border-t px-1 pt-3 pb-1"
          >
            <Link
              href={withParams(base, { sort })}
              aria-current={!brand ? "true" : undefined}
              className="capsule hover:bg-mineral aria-[current=true]:bg-glow-soft inline-flex h-9 items-center px-3.5 text-sm"
              scroll={false}
            >
              Toate brandurile
            </Link>
            {brands.slice(0, 18).map((b) => (
              <Link
                key={b.slug}
                href={withParams(base, { sort, brand: b.slug })}
                aria-current={brand === b.slug ? "true" : undefined}
                className="capsule hover:bg-mineral aria-[current=true]:bg-glow-soft inline-flex h-9 items-center gap-1.5 px-3.5 text-sm"
                scroll={false}
              >
                {b.name}
                <span className="tabular text-moss text-xs">{b.count}</span>
              </Link>
            ))}
          </nav>
        ) : null}
      </div>

      {items.length ? (
        <ProductGrid products={items} />
      ) : (
        <EmptyState title="Niciun produs aici momentan.">
          <Link
            href={base}
            className="capsule bg-ink text-porcelain inline-flex h-11 items-center px-5 text-sm"
          >
            Elimină filtrele
          </Link>
        </EmptyState>
      )}
      <Pagination base={base} page={page} pages={pages} keep={{ brand, sort }} />
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      <div className="bg-mineral-deep h-20 w-2/3 animate-pulse rounded-3xl" />
      <GridSkeleton />
    </div>
  );
}
