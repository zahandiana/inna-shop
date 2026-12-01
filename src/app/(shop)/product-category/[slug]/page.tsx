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
  const all = await getCategoriesWithCounts();

  // În stânga: subcategoriile, dacă există; altfel categoriile surori din aceeași lume.
  const children = all.filter((c) => c.parentId === cat.id && c.count > 0);
  const siblings = all.filter(
    (c) => !c.parentId && c.count > 0 && worldOfCategory(c.slug).key === world.key,
  );
  const links = (children.length ? children : siblings)
    .sort((a, b) => b.count - a.count)
    .map((c) => ({
      name: c.name,
      href: categoryPath(c.slug),
      count: c.count,
      active: c.slug === cat.slug,
    }));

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
      scope={{ categoryIds: [cat.id] }}
      searchParams={sp}
      categoryTitle={children.length ? "Subcategorii" : world.name}
      categoryLinks={links}
      parentLink={{ label: `Tot din ${world.name}`, href: worldPath(world.key) }}
    />
  );
}
