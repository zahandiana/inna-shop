import "@fontsource-variable/geologica/full.css";
import type { Metadata, Viewport } from "next";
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
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
