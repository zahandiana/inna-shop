import Link from "next/link";
import { Suspense } from "react";
import { CartButton } from "@/components/cart/cart-drawer";
import { CategoryMobileNav } from "@/components/category-nav";
import { SearchBox } from "@/components/search-box";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-[-0.06em] ${className}`}>
      inna<span className="text-moss font-light">shop</span>
    </span>
  );
}

export function SiteHeader() {
  return (
    <>
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
        <div className="glass capsule mx-auto flex h-16 max-w-[96rem] items-center gap-3 pr-2.5 pl-6 sm:gap-6">
          <Link href="/" aria-label="Inna Shop — prima pagină" className="text-2xl lg:w-[13.5rem]">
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
      </header>
      <div className="mx-auto mt-2 flex w-full max-w-[96rem] gap-2 px-3 sm:px-5 lg:hidden">
        <Suspense fallback={<div className="h-11 w-32" />}>
          <CategoryMobileNav />
        </Suspense>
        <div className="flex-1 md:hidden">
          <Suspense fallback={<div className="h-11" />}>
            <SearchBox placeholder="Caută produse" />
          </Suspense>
        </div>
      </div>
    </>
  );
}
