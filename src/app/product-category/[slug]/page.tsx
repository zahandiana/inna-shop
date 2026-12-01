import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { getCategoryBySlug, getCategoryProducts } from "@/lib/queries";
import { categoryPath } from "@/lib/urls";

type Props = PageProps<"/product-category/[slug]">;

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
    <Suspense fallback={<GridSkeleton />}>
      <Category params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await getCategoryBySlug(slug);
  if (!cat) notFound();

  const page = Math.max(1, Number(sp.page) || 1);
  const { items, total, pages } = await getCategoryProducts(cat.id, page);

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">{cat.name}</h1>
        <p className="text-sm text-neutral-500">{total} produse</p>
      </header>
      {cat.children.length ? (
        <ul className="flex flex-wrap gap-2">
          {cat.children.map((c) => (
            <li key={c.slug}>
              <Link
                href={categoryPath(c.slug)}
                className="rounded-full border px-3 py-1 text-sm hover:bg-neutral-50"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <ProductGrid products={items} />
      {pages > 1 ? (
        <nav className="flex justify-center gap-2" aria-label="Paginare">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={n === 1 ? categoryPath(cat.slug) : `${categoryPath(cat.slug)}?page=${n}`}
              aria-current={n === page ? "page" : undefined}
              className="rounded border px-3 py-1 text-sm aria-[current=page]:bg-neutral-900 aria-[current=page]:text-white"
            >
              {n}
            </Link>
          ))}
        </nav>
      ) : null}
    </section>
  );
}
