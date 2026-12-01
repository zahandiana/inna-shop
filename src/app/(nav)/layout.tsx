import { Suspense } from "react";
import { CategorySidebar } from "@/components/category-nav";

/** Paginile cu lista de categorii în stânga (prima pagină, produs, pagini informative). */
export default function NavLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid gap-8 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10">
      <aside className="no-scrollbar sticky top-24 hidden h-[calc(100dvh-7rem)] overflow-y-auto pb-10 lg:block">
        <Suspense fallback={<SidebarSkeleton />}>
          <CategorySidebar />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 14 }, (_, i) => (
        <div
          key={i}
          className="bg-mineral-deep h-6 animate-pulse rounded-lg"
          style={{ width: `${60 + ((i * 17) % 35)}%` }}
        />
      ))}
    </div>
  );
}
