import { connection } from "next/server";
import { countProductsInCategories, getCategoriesWithCounts } from "@/lib/queries";
import { categoryPath, worldPath } from "@/lib/urls";
import { WORLDS, worldOfCategory } from "@/lib/worlds";
import { MobileNav } from "./mobile-nav";
import { SidebarNav, type NavGroup } from "./sidebar-nav";

/** Datele pentru navigarea pe categorii (lumi → categorii, cu numărul de produse). */
async function getNavGroups(): Promise<NavGroup[]> {
  await connection();
  const [cats, worldCounts] = await Promise.all([
    getCategoriesWithCounts(),
    Promise.all(WORLDS.map((w) => countProductsInCategories(w.categorySlugs))),
  ]);
  const top = cats.filter((c) => !c.parentId && c.count > 0);
  return WORLDS.map((w, i) => ({
    key: w.key,
    name: w.name,
    href: worldPath(w.key),
    count: worldCounts[i],
    items: top
      .filter((c) => worldOfCategory(c.slug).key === w.key)
      .sort((a, b) => b.count - a.count)
      .map((c) => ({ name: c.name, href: categoryPath(c.slug), count: c.count })),
  })).filter((g) => g.items.length);
}

export async function CategorySidebar() {
  const groups = await getNavGroups().catch(() => []);
  return (
    <nav aria-label="Categorii">
      <SidebarNav groups={groups} />
    </nav>
  );
}

export async function CategoryMobileNav() {
  const groups = await getNavGroups().catch(() => []);
  return <MobileNav groups={groups} />;
}
