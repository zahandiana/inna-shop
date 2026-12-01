"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin/", label: "Panou", exact: true },
  { href: "/admin/produse/", label: "Produse" },
  { href: "/admin/produse/nou/", label: "Adaugă produs", exact: true },
  { href: "/admin/comenzi/", label: "Comenzi" },
];

const SOON = ["Clienți", "Cupoane", "Marketplace-uri"];

export function AdminNav() {
  const path = usePathname();
  const norm = (p: string) => (p.endsWith("/") ? p : p + "/");
  const active = (href: string, exact?: boolean) =>
    exact
      ? norm(path) === href
      : norm(path).startsWith(href) && !norm(path).startsWith("/admin/produse/nou/");

  return (
    <nav aria-label="Administrare" className="flex flex-col gap-1">
      {ITEMS.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(i.href, i.exact) ? "page" : undefined}
          className="text-porcelain/75 hover:bg-ink-soft hover:text-porcelain aria-[current=page]:bg-ink-soft aria-[current=page]:text-porcelain rounded-xl px-3 py-2 text-sm font-medium aria-[current=page]:shadow-[inset_3px_0_0_var(--color-glow)]"
        >
          {i.label}
        </Link>
      ))}
      <p className="text-porcelain/40 mt-5 px-3 text-xs">În curând</p>
      {SOON.map((s) => (
        <span key={s} className="text-porcelain/35 px-3 py-1.5 text-sm">
          {s}
        </span>
      ))}
    </nav>
  );
}
