import { Suspense } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AnnouncementBar } from "@/components/store-info";

/** Magazinul public: bara de anunț, header, conținut, footer. */
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#continut"
        className="capsule bg-ink text-porcelain sr-only z-50 px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Sari la conținut
      </a>
      <Suspense fallback={<div className="bg-ink h-9" />}>
        <AnnouncementBar />
      </Suspense>
      <SiteHeader />
      <main id="continut" className="mx-auto w-full max-w-[96rem] min-w-0 flex-1 px-4 pt-6 sm:px-8">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
