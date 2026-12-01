import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTopCategories } from "@/lib/queries";
import { categoryPath } from "@/lib/urls";

export function SiteHeader() {
  return (
    <header className="border-b border-neutral-200">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          Inna Shop
        </Link>
      </div>
      <nav className="mx-auto max-w-7xl overflow-x-auto px-4 pb-3">
        <Suspense fallback={<div className="h-6" />}>
          <CategoryNav />
        </Suspense>
      </nav>
    </header>
  );
}

async function CategoryNav() {
  await connection();
  const cats = await getTopCategories().catch(() => []);
  return (
    <ul className="flex gap-4 text-sm whitespace-nowrap">
      {cats.map((c) => (
        <li key={c.id}>
          <Link href={categoryPath(c.slug)} className="hover:underline">
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
