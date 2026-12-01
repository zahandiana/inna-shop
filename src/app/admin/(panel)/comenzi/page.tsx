import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { STATUS_LABEL } from "@/lib/checkout/orders";
import { buildUrl } from "@/lib/filters";
import { countLabel, formatPrice } from "@/lib/format";
import { listAdminOrders, ORDER_STATUSES, STATUS_TONE } from "@/lib/admin/orders";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Comenzi" };

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const dateFmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeStyle: "short" });

const INVOICE_SHORT: Record<string, string> = {
  failed: "Factură neemisă",
  uncertain: "Factură de verificat",
  pending: "Factură în curs",
  reversed: "Factură stornată",
};

export default function OrdersPage({ searchParams }: PageProps<"/admin/comenzi">) {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin(["owner", "orders"]);
  const sp = await searchParams;
  const f = {
    q: str(sp.q),
    status: str(sp.status) || undefined,
    withdrawal: sp.retragere === "1",
    invoiceIssues: sp.factura === "probleme",
    page: Math.max(1, Number(str(sp.page)) || 1),
  };
  const { items, total, pages } = await listAdminOrders(f);
  const keep = {
    q: f.q,
    status: f.status,
    retragere: f.withdrawal ? "1" : undefined,
    factura: f.invoiceIssues ? "probleme" : undefined,
  };
  const field =
    "bg-porcelain h-10 rounded-xl px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none";

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-4xl font-semibold">Comenzi</h1>
        <p className="text-moss tabular text-sm">{countLabel(total, "comandă", "comenzi")}</p>
      </header>

      <form className="flex flex-wrap items-center gap-2" action="/admin/comenzi/">
        <input
          name="q"
          type="search"
          defaultValue={f.q}
          placeholder="Nr. comandă, nume, e-mail, telefon"
          className={`${field} min-w-72 flex-1`}
        />
        <select name="status" defaultValue={f.status ?? ""} className={field} aria-label="Status">
          <option value="">Toate statusurile</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-2 text-sm">
          <input
            type="checkbox"
            name="retragere"
            value="1"
            defaultChecked={f.withdrawal}
            className="accent-ink size-4"
          />
          Doar cereri de retragere
        </label>
        <label className="flex items-center gap-2 px-2 text-sm">
          <input
            type="checkbox"
            name="factura"
            value="probleme"
            defaultChecked={f.invoiceIssues}
            className="accent-ink size-4"
          />
          Facturi cu probleme
        </label>
        <button
          type="submit"
          className="capsule bg-ink text-porcelain h-10 px-5 text-sm font-medium"
        >
          Filtrează
        </button>
        {Object.values(keep).some(Boolean) ? (
          <Link href="/admin/comenzi/" className="text-moss px-2 text-sm underline">
            Resetează
          </Link>
        ) : null}
      </form>

      <div className="bg-porcelain overflow-x-auto rounded-[1.5rem] shadow-[inset_0_0_0_1px_var(--color-lichen)]">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="text-moss border-lichen border-b text-xs">
            <tr>
              <th className="px-4 py-3 font-medium">Comanda</th>
              <th className="px-2 py-3 font-medium">Data</th>
              <th className="px-2 py-3 font-medium">Client</th>
              <th className="px-2 py-3 text-right font-medium">Total</th>
              <th className="px-2 py-3 font-medium">Plată</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-lichen/60 divide-y">
            {items.map((o) => (
              <tr key={o.id} className="hover:bg-mineral/50">
                <td className="px-4 py-3">
                  <Link href={`/admin/comenzi/${o.id}/`} className="font-semibold hover:underline">
                    #{o.number}
                  </Link>
                  <span className="text-moss block text-xs">
                    {countLabel(o.itemCount, "produs", "produse")}
                    {o.source === "wordpress" ? " · WordPress" : ""}
                  </span>
                </td>
                <td className="text-moss tabular px-2 py-3 whitespace-nowrap">
                  {dateFmt.format(o.createdAt)}
                </td>
                <td className="px-2 py-3">
                  {[o.billing?.firstName, o.billing?.lastName].filter(Boolean).join(" ") || "—"}
                  <span className="text-moss block text-xs">{o.email}</span>
                </td>
                <td className="tabular px-2 py-3 text-right font-medium whitespace-nowrap">
                  {formatPrice(o.total)}
                </td>
                <td className="px-2 py-3">
                  {o.paymentMethodTitle ?? "—"}
                  <span className="text-moss block text-xs">
                    {[
                      o.paidAt ? "Plătită" : "",
                      INVOICE_SHORT[o.invoice ?? ""] ?? (o.invoice ? `Factura ${o.invoice}` : ""),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`capsule px-2.5 py-1 text-xs whitespace-nowrap ${STATUS_TONE[o.status] ?? "bg-mineral"}`}
                  >
                    {STATUS_LABEL[o.status] ?? o.status}
                  </span>
                  {o.withdrawalRequestedAt ? (
                    <span className="text-alert mt-1 block text-xs font-medium">
                      Cere retragerea
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length ? (
          <p className="text-moss p-8 text-center">Nicio comandă pentru filtrele alese.</p>
        ) : null}
      </div>

      {pages > 1 ? (
        <nav aria-label="Paginare" className="flex items-center justify-center gap-2 text-sm">
          {f.page > 1 ? (
            <Link
              href={buildUrl("/admin/comenzi/", { ...keep, page: f.page - 1 })}
              className="capsule hover:bg-porcelain px-4 py-2"
            >
              Înapoi
            </Link>
          ) : null}
          <span className="tabular text-moss">
            Pagina {f.page} din {pages}
          </span>
          {f.page < pages ? (
            <Link
              href={buildUrl("/admin/comenzi/", { ...keep, page: f.page + 1 })}
              className="capsule hover:bg-porcelain px-4 py-2"
            >
              Înainte
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
