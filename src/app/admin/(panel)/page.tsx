import Link from "next/link";
import { Suspense } from "react";
import { getOrderCounts } from "@/lib/admin/orders";
import { getDashboardStats } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";

const nf = new Intl.NumberFormat("ro-RO");

export default function AdminHome() {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-48 animate-pulse rounded-3xl" />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const admin = await requireAdmin();
  const [s, oc] = await Promise.all([getDashboardStats(), getOrderCounts()]);
  const cards = [
    {
      label: "Comenzi de procesat",
      value: oc.toProcess,
      href: "/admin/comenzi/?status=processing",
      warn: oc.toProcess > 0,
    },
    {
      label: "Facturi cu probleme",
      value: oc.invoiceIssues,
      href: "/admin/comenzi/?factura=probleme",
      warn: oc.invoiceIssues > 0,
    },
    {
      label: "Cereri de retragere deschise",
      value: oc.withdrawals,
      href: "/admin/comenzi/?retragere=1",
      warn: oc.withdrawals > 0,
    },
    {
      label: "Produse publicate",
      value: s.products.published,
      href: "/admin/produse/?status=publish",
    },
    { label: "Ciorne", value: s.products.drafts, href: "/admin/produse/?status=draft" },
    {
      label: "Publicate, fără stoc",
      value: s.products.outOfStock,
      href: "/admin/produse/?status=publish&stoc=outofstock",
      warn: s.products.outOfStock > 0,
    },
    { label: "Publicate, fără imagine", value: s.products.noImage, warn: s.products.noImage > 0 },
    { label: "Comenzi în ultimele 30 de zile", value: s.orders.last30, href: "/admin/comenzi/" },
    { label: "Modificate în adminul nou", value: s.products.editedLocally },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-moss text-sm">Bună, {admin.name.split(" ")[0]}</p>
          <h1 className="text-4xl font-semibold">Panou</h1>
        </div>
        <Link
          href="/admin/produse/nou/"
          className="capsule bg-ink text-porcelain hover:bg-ink-soft inline-flex h-11 items-center px-5 text-sm font-medium"
        >
          Adaugă produs
        </Link>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const inner = (
            <>
              <span className="text-moss text-sm">{c.label}</span>
              <span className={`tabular text-4xl font-semibold ${c.warn ? "text-alert" : ""}`}>
                {nf.format(c.value)}
              </span>
            </>
          );
          return (
            <li key={c.label}>
              {c.href ? (
                <Link
                  href={c.href}
                  className="bg-porcelain flex flex-col gap-2 rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)] hover:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
                >
                  {inner}
                </Link>
              ) : (
                <div className="bg-porcelain flex flex-col gap-2 rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
