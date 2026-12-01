import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Address } from "@/db/schema";
import { InvoicePanel } from "@/components/admin/invoice-panel";
import { ShipmentPanel } from "@/components/admin/shipment-panel";
import { getAdminOrder, ORDER_STATUSES, STATUS_TONE } from "@/lib/admin/orders";
import { requireAdmin } from "@/lib/auth/session";
import { STATUS_LABEL } from "@/lib/checkout/orders";
import { formatPrice } from "@/lib/format";
import { addOrderNote, updateOrderStatus } from "../actions";

export const metadata: Metadata = { title: "Comandă" };

type Props = PageProps<"/admin/comenzi/[id]">;
const dateFmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short" });

export default function OrderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <OrderDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function AddressBlock({
  title,
  a,
  email,
}: {
  title: string;
  a: Address | null;
  email?: string | null;
}) {
  const lines = [
    a?.company &&
      `${a.company}${a.cui ? ` · CUI ${a.cui}` : ""}${a.regCom ? ` · ${a.regCom}` : ""}`,
    [a?.firstName, a?.lastName].filter(Boolean).join(" "),
    a?.address1,
    a?.address2,
    [a?.city, a?.state].filter(Boolean).join(", "),
    a?.postcode,
    a?.phone,
    email,
  ].filter(Boolean);
  return (
    <div className="bg-porcelain rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
      <h2 className="mb-2 font-semibold">{title}</h2>
      <p className="text-sm whitespace-pre-line select-all">{lines.join("\n") || "—"}</p>
    </div>
  );
}

async function OrderDetail({ params, searchParams }: Props) {
  await requireAdmin(["owner", "orders"]);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const o = await getAdminOrder(Number(id));
  if (!o) notFound();
  const netopia = (o.meta as { netopia?: { ntpID?: string; status?: number } } | null)?.netopia;
  const smartbill = Object.entries((o.meta as Record<string, unknown> | null) ?? {}).filter(([k]) =>
    /smartbill|factur|invoice/i.test(k),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link href="/admin/comenzi/" className="text-moss text-sm hover:underline">
          ‹ Comenzi
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold">Comanda #{o.number}</h1>
          <span className={`capsule px-3 py-1 text-sm ${STATUS_TONE[o.status] ?? "bg-mineral"}`}>
            {STATUS_LABEL[o.status] ?? o.status}
          </span>
        </div>
        <p className="text-moss text-sm">
          Plasată {dateFmt.format(o.createdAt)} ·{" "}
          {o.source === "site" ? "site-ul nou" : "WordPress"}
          {o.ip ? ` · IP ${o.ip}` : ""}
        </p>
        {sp.salvat ? (
          <p role="status" className="bg-glow-soft mt-2 w-fit rounded-xl px-4 py-2 text-sm">
            Comanda a fost actualizată.
          </p>
        ) : null}
        {o.withdrawalRequestedAt ? (
          <p className="text-alert mt-2 w-fit rounded-xl bg-[#f8d9d2] px-4 py-2 text-sm font-medium">
            Clientul a cerut retragerea din contract pe {dateFmt.format(o.withdrawalRequestedAt)}.
            Vezi motivul în notițe.
          </p>
        ) : null}
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <section className="bg-porcelain rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
            <h2 className="mb-3 text-lg font-semibold">Produse</h2>
            <table className="w-full text-sm">
              <tbody className="divide-lichen/60 divide-y">
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2.5 pr-3">
                      {i.productId ? (
                        <Link href={`/admin/produse/${i.productId}/`} className="hover:underline">
                          {i.name}
                        </Link>
                      ) : (
                        i.name
                      )}
                      {i.sku ? <span className="text-moss block text-xs">Cod {i.sku}</span> : null}
                    </td>
                    <td className="tabular text-moss px-3 py-2.5 text-right whitespace-nowrap">
                      {i.quantity} × {formatPrice(i.price)}
                    </td>
                    <td className="tabular py-2.5 text-right font-medium whitespace-nowrap">
                      {formatPrice(i.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="tabular border-lichen mt-3 ml-auto flex max-w-xs flex-col gap-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-moss">Livrare</dt>
                <dd>{formatPrice(o.shippingTotal)}</dd>
              </div>
              {Number(o.discountTotal) ? (
                <div className="flex justify-between">
                  <dt className="text-moss">Reducere</dt>
                  <dd>−{formatPrice(o.discountTotal)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatPrice(o.total)}</dd>
              </div>
            </dl>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <AddressBlock title="Facturare" a={o.billing} email={o.email} />
            <AddressBlock title="Livrare" a={o.shipping} />
          </div>

          {o.customerNote ? (
            <section className="bg-porcelain rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
              <h2 className="mb-2 font-semibold">Observațiile clientului</h2>
              <p className="text-sm whitespace-pre-line">{o.customerNote}</p>
            </section>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <section className="bg-porcelain flex flex-col gap-3 rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
            <h2 className="text-lg font-semibold">Status</h2>
            <form action={updateOrderStatus.bind(null, o.id)} className="flex flex-col gap-3">
              <select
                name="status"
                defaultValue={o.status}
                className="h-11 rounded-xl bg-white px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              {o.source === "site" ? (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="restock"
                    defaultChecked
                    className="accent-ink mt-0.5 size-4"
                  />
                  La anulare/rambursare, repune produsele în stoc
                </label>
              ) : null}
              <button className="capsule bg-ink text-porcelain hover:bg-ink-soft h-11 text-sm font-medium">
                Actualizează statusul
              </button>
            </form>
          </section>

          <ShipmentPanel
            orderId={o.id}
            shipments={o.shipments}
            error={typeof sp.eroare_awb === "string" ? sp.eroare_awb : undefined}
            flash={sp.awb === "1"}
          />

          <InvoicePanel
            orderId={o.id}
            orderStatus={o.status}
            source={o.source}
            invoices={o.invoices}
            legacy={smartbill}
            error={typeof sp.eroare_factura === "string" ? sp.eroare_factura : undefined}
            flash={
              sp.factura === "emisa"
                ? "Factura a fost emisă."
                : sp.factura === "stornata"
                  ? "Factura a fost stornată."
                  : undefined
            }
          />

          <section className="bg-porcelain flex flex-col gap-2 rounded-[1.5rem] p-6 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]">
            <h2 className="text-lg font-semibold">Plată</h2>
            <p>{o.paymentMethodTitle ?? "—"}</p>
            <p className="text-moss">
              {o.paidAt ? `Plătită pe ${dateFmt.format(o.paidAt)}` : "Neplătită"}
            </p>
            {o.transactionId || netopia?.ntpID ? (
              <p className="text-moss">Tranzacție NETOPIA: {o.transactionId ?? netopia?.ntpID}</p>
            ) : null}
          </section>

          <section className="bg-porcelain flex flex-col gap-3 rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
            <h2 className="text-lg font-semibold">Notițe</h2>
            <form action={addOrderNote.bind(null, o.id)} className="flex flex-col gap-2">
              <textarea
                name="note"
                rows={2}
                placeholder="Notiță internă (ex. sunat clientul)"
                className="rounded-xl bg-white px-3 py-2 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none"
              />
              <button className="capsule hover:bg-mineral h-9 w-fit px-4 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-lichen)]">
                Adaugă notița
              </button>
            </form>
            <ul className="divide-lichen/60 flex flex-col divide-y text-sm">
              {o.notes.map((n) => (
                <li key={n.id} className="py-2.5">
                  <p className={n.customerNote ? "text-alert" : ""}>{n.note}</p>
                  <p className="text-moss text-xs">
                    {n.author ?? "—"} · {dateFmt.format(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
