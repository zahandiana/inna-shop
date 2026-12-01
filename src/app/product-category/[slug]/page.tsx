import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, Pagination, SortBar, withParams } from "@/components/listing";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import {
  getCategoryBrands,
  getCategoryBySlug,
  getCategoryProducts,
  parseSort,
} from "@/lib/queries";
import { categoryPath } from "@/lib/urls";
import { worldOfCategory } from "@/lib/worlds";

type Props = PageProps<"/product-category/[slug]">;

const nf = new Intl.NumberFormat("ro-RO");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cat = await getCategoryBySlug(slug);
  if (!cat) return {};
  return {
    title: cat.seo?.title ?? cat.name,
    description: cat.seo?.description ?? cat.description ?? undefined,
    alternates: { canonical: categoryPath(cat.slug) },
  };
}

export default function CategoryPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<CategorySkeleton />}>
      <Category params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function CategorySkeleton() {
  return (
    <div className="flex flex-col gap-10 pt-8">
      <div className="bg-mineral-deep h-24 w-2/3 animate-pulse rounded-3xl" />
      <GridSkeleton />
    </div>
  );
}

async function Category({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await getCategoryBySlug(slug);
  if (!cat) notFound();

  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp.sort);
  const brand = typeof sp.brand === "string" ? sp.brand : undefined;
  const base = categoryPath(cat.slug);
  const [{ items, total, pages }, brands] = await Promise.all([
    getCategoryProducts(cat.id, { page, sort, brand }),
    getCategoryBrands(cat.id),
  ]);
  const world = worldOfCategory(cat.slug);
  const activeBrand = brands.find((b) => b.slug === brand);

  return (
    <div className="flex flex-col gap-10 pt-6">
      <header className="flex flex-col gap-5">
        <nav aria-label="Navigare" className="text-moss text-sm">
          <Link href="/" className="hover:text-ink">
            Acasă
          </Link>
          <span className="px-2">/</span>
          <span>{world.name}</span>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h1 className="max-w-4xl text-[clamp(2.5rem,6vw,5.5rem)] leading-[0.95] font-semibold">
            {cat.name}
          </h1>
          <p className="tabular text-moss pb-2">
            <span className="text-ink text-2xl font-semibold">{nf.format(total)}</span>{" "}
            {total === 1 ? "produs" : "produse"}
            {activeBrand ? ` de la ${activeBrand.name}` : ""}
          </p>
        </div>
        {cat.description ? <p className="text-moss max-w-2xl">{cat.description}</p> : null}
      </header>

      <div className="flex flex-col gap-4">
        {cat.children.length ? (
          <ul className="flex flex-wrap gap-2">
            {cat.children.map((c) => (
              <li key={c.slug}>
                <Link
                  href={categoryPath(c.slug)}
                  className="capsule bg-porcelain hover:bg-ink hover:text-porcelain inline-flex h-10 items-center px-4 text-sm"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="border-lichen flex flex-col gap-4 border-y py-4 lg:flex-row lg:items-center lg:justify-between">
          <SortBar base={base} current={sort} keep={{ brand }} />
          {brands.length > 1 ? (
            <BrandFilter base={base} brands={brands} active={brand} sort={sort} />
          ) : null}
        </div>
      </div>

      {items.length ? (
        <ProductGrid products={items} />
      ) : (
        <EmptyState title="Niciun produs aici momentan.">
          <Link
            href={base}
            className="capsule bg-ink text-porcelain inline-flex h-11 items-center px-5 text-sm"
          >
            Vezi toată categoria
          </Link>
        </EmptyState>
      )}
      <Pagination base={base} page={page} pages={pages} keep={{ brand, sort }} />
    </div>
  );
}

function BrandFilter({
  base,
  brands,
  active,
  sort,
}: {
  base: string;
  brands: { name: string; slug: string; count: number }[];
  active?: string;
  sort: string;
}) {
  return (
    <nav
      aria-label="Filtrează după brand"
      className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1"
    >
      <Link
        href={withParams(base, { sort })}
        aria-current={!active ? "true" : undefined}
        className="capsule hover:bg-porcelain aria-[current=true]:bg-glow-soft inline-flex h-10 shrink-0 items-center px-4 text-sm"
        scroll={false}
      >
        Toate brandurile
      </Link>
      {brands.slice(0, 14).map((b) => (
        <Link
          key={b.slug}
          href={withParams(base, { sort, brand: b.slug })}
          aria-current={active === b.slug ? "true" : undefined}
          className="capsule hover:bg-porcelain aria-[current=true]:bg-glow-soft inline-flex h-10 shrink-0 items-center gap-2 px-4 text-sm"
          scroll={false}
        >
          {b.name}
          <span className="tabular text-moss">{b.count}</span>
        </Link>
      ))}
    </nav>
  );
}
