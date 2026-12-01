import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingSkeleton, ListingView } from "@/components/listing-view";
import { getCategoriesWithCounts, getCategoryBySlug } from "@/lib/queries";
import { categoryPath, worldPath } from "@/lib/urls";
import { worldOfCategory } from "@/lib/worlds";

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
    <Suspense fallback={<ListingSkeleton />}>
      <Category params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await getCategoryBySlug(slug);
  if (!cat) notFound();
  const world = worldOfCategory(cat.slug);
  const counts = new Map((await getCategoriesWithCounts()).map((c) => [c.slug, c.count]));

  return (
    <ListingView
      title={cat.name}
      description={cat.description}
      crumbs={[
        { label: "Acasă", href: "/" },
        { label: world.name, href: worldPath(world.key) },
        { label: cat.name },
      ]}
      base={categoryPath(cat.slug)}
      categoryIds={[cat.id]}
      searchParams={sp}
      chips={cat.children.map((c) => ({
        label: c.name,
        href: categoryPath(c.slug),
        count: counts.get(c.slug),
      }))}
    />
  );
}
