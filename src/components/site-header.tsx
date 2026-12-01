import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CartButton } from "@/components/cart/cart-drawer";
import { SearchBox } from "@/components/search-box";
import { getCategoriesWithCounts } from "@/lib/queries";
import { categoryPath } from "@/lib/urls";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-[-0.06em] ${className}`}>
      inna<span className="text-moss font-light">shop</span>
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
      <div className="glass capsule mx-auto flex h-16 max-w-[90rem] items-center gap-3 pr-2.5 pl-6 sm:gap-6">
        <Link href="/" aria-label="Inna Shop — prima pagină" className="text-2xl">
          <Wordmark />
        </Link>
        <div className="hidden flex-1 md:block">
          <Suspense fallback={<div className="h-11" />}>
            <SearchBox placeholder="Caută produse, branduri, ingrediente" />
          </Suspense>
        </div>
        <div className="ml-auto md:ml-0">
          <CartButton />
        </div>
      </div>
      <div className="mx-auto mt-2 max-w-[90rem] md:hidden">
        <Suspense fallback={<div className="h-11" />}>
          <SearchBox placeholder="Caută în magazin" />
        </Suspense>
      </div>
      <nav aria-label="Categorii" className="mx-auto max-w-[90rem]">
        <Suspense fallback={<div className="h-12" />}>
          <CategoryRail />
        </Suspense>
      </nav>
    </header>
  );
}

async function CategoryRail() {
  await connection();
  const cats = (await getCategoriesWithCounts().catch(() => []))
    .filter((c) => !c.parentId && c.count > 0)
    .sort((a, b) => b.count - a.count);
  return (
    <ul className="rail-fade no-scrollbar flex gap-1 overflow-x-auto py-2 pl-3 text-sm whitespace-nowrap">
      {cats.map((c) => (
        <li key={c.id}>
          <Link
            href={categoryPath(c.slug)}
            className="capsule text-ink/80 hover:bg-porcelain hover:text-ink inline-flex h-9 items-center px-3.5 transition-colors"
          >
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
