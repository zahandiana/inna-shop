"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavGroup = {
  key: string;
  name: string;
  href: string;
  count: number;
  items: { name: string; href: string; count: number }[];
};

const nf = new Intl.NumberFormat("ro-RO");

/** Lista de categorii grupată pe lumi; evidențiază pagina curentă. */
export function SidebarNav({
  groups,
  onNavigate,
}: {
  groups: NavGroup[];
  onNavigate?: () => void;
}) {
  const path = usePathname();
  const isActive = (href: string) => path === href || path === href.replace(/\/$/, "");

  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`nav-${g.key}`}>
          <Link
            id={`nav-${g.key}`}
            href={g.href}
            onClick={onNavigate}
            aria-current={isActive(g.href) ? "page" : undefined}
            className="hover:bg-porcelain aria-[current=page]:bg-ink aria-[current=page]:text-porcelain flex items-baseline justify-between rounded-xl px-3 py-2 transition-colors"
          >
            <span className="text-lg font-semibold tracking-tight">{g.name}</span>
            <span className="tabular text-moss [[aria-current=page]_&]:text-glow text-xs">
              {nf.format(g.count)}
            </span>
          </Link>
          <ul className="mt-1 flex flex-col">
            {g.items.map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  onClick={onNavigate}
                  aria-current={isActive(c.href) ? "page" : undefined}
                  className="text-ink/80 hover:bg-porcelain hover:text-ink aria-[current=page]:bg-porcelain aria-[current=page]:text-ink flex items-baseline justify-between gap-3 rounded-xl px-3 py-1.5 text-sm transition-colors aria-[current=page]:font-medium aria-[current=page]:shadow-[inset_3px_0_0_var(--color-glow)]"
                >
                  <span>{c.name}</span>
                  <span className="tabular text-moss text-xs">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
