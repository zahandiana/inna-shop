import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getFooterPages } from "@/lib/queries";
import { contentPath } from "@/lib/urls";
import { WORLDS } from "@/lib/worlds";
import { Wordmark } from "./site-header";

export function SiteFooter() {
  return (
    <footer className="bg-ink text-porcelain mt-24 rounded-t-[var(--radius-tile)] px-6 pt-16 pb-10 sm:px-10">
      <div className="mx-auto grid max-w-[90rem] gap-12 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="flex flex-col gap-4">
          <Wordmark className="[&>span]:text-glow-soft/60 text-5xl" />
          <p className="text-porcelain/65 max-w-xs text-sm">
            Marketplace de produse naturale pentru cămară, sănătate, îngrijire și casă.
          </p>
        </div>
        {WORLDS.map((w) => (
          <div key={w.key} className="flex flex-col gap-3">
            <h2 className="text-glow text-sm font-medium">{w.name}</h2>
            <p className="text-porcelain/65 text-sm">{w.description}</p>
          </div>
        ))}
      </div>
      <div className="border-porcelain/15 text-porcelain/55 mx-auto mt-16 flex max-w-[90rem] flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
        <span>© Inna Shop</span>
        <Suspense fallback={null}>
          <FooterPages />
        </Suspense>
      </div>
    </footer>
  );
}

async function FooterPages() {
  await connection();
  const pages = await getFooterPages().catch(() => []);
  return (
    <nav aria-label="Informații" className="flex flex-wrap gap-x-5 gap-y-2">
      {pages.map((p) => (
        <Link key={p.path} href={contentPath(p.path)} className="hover:text-porcelain">
          {p.title}
        </Link>
      ))}
    </nav>
  );
}
