import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingSkeleton, ListingView } from "@/components/listing-view";
import { getCategoriesWithCounts } from "@/lib/queries";
import { categoryPath, worldPath } from "@/lib/urls";
import { WORLDS, worldOfCategory } from "@/lib/worlds";

type Props = PageProps<"/colectii/[world]">;

export function generateStaticParams() {
  return WORLDS.map((w) => ({ world: w.key }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { world } = await params;
  const w = WORLDS.find((x) => x.key === world);
  if (!w) return {};
  return { title: w.name, description: w.description, alternates: { canonical: worldPath(w.key) } };
}

export default function WorldPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <World params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function World({ params, searchParams }: Props) {
  const [{ world }, sp] = await Promise.all([params, searchParams]);
  const w = WORLDS.find((x) => x.key === world);
  if (!w) notFound();

  const cats = (await getCategoriesWithCounts())
    .filter((c) => !c.parentId && worldOfCategory(c.slug).key === w.key && c.count > 0)
    .sort((a, b) => b.count - a.count);

  return (
    <ListingView
      title={w.name}
      description={w.description}
      crumbs={[{ label: "Acasă", href: "/" }, { label: w.name }]}
      base={worldPath(w.key)}
      scope={{ categoryIds: cats.map((c) => c.id) }}
      searchParams={sp}
      categoryTitle="Categorii"
      categoryLinks={cats.map((c) => ({
        name: c.name,
        href: categoryPath(c.slug),
        count: c.count,
      }))}
    />
  );
}
