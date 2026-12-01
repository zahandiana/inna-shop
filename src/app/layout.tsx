import "@fontsource-variable/geologica/full.css";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { CategorySidebar } from "@/components/category-nav";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AnnouncementBar } from "@/components/store-info";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Inna Shop — produse naturale pentru cămară, sănătate și casă",
    template: "%s | Inna Shop",
  },
  description:
    "Marketplace de produse naturale: alimente bio, suplimente, cosmetice naturale și detergenți ecologici.",
};

export const viewport: Viewport = {
  themeColor: "#e8ede7",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ro" className="h-full">
      <body className="flex min-h-full flex-col">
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
        <div className="mx-auto grid w-full max-w-[96rem] flex-1 gap-8 px-4 pt-6 sm:px-8 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10">
          <aside className="no-scrollbar sticky top-24 hidden h-[calc(100dvh-7rem)] overflow-y-auto pb-10 lg:block">
            <Suspense fallback={<SidebarSkeleton />}>
              <CategorySidebar />
            </Suspense>
          </aside>
          <main id="continut" className="min-w-0">
            {children}
          </main>
        </div>
        <SiteFooter />
      </body>
    </html>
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
