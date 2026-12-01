import "@fontsource-variable/geologica/full.css";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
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
        <main
          id="continut"
          className="mx-auto w-full max-w-[96rem] min-w-0 flex-1 px-4 pt-6 sm:px-8"
        >
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
