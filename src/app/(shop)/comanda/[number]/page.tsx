import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClearCart } from "@/components/cart/clear-cart";
import { getOrderByKey, STATUS_LABEL } from "@/lib/checkout/orders";
import { formatPrice } from "@/lib/format";
import { requestWithdrawal, retryCardPayment } from "../../checkout/actions";

export const metadata: Metadata = { title: "Comanda ta", robots: { index: false, follow: false } };

type Props = PageProps<"/comanda/[number]">;
const dateFmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "long", timeStyle: "short" });

export default function OrderPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <Order params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Order({ params, searchParams }: Props) {
  const [{ number }, sp] = await Promise.all([params, searchParams]);
  const key = typeof sp.cheie === "string" ? sp.cheie : "";
  const order = await getOrderByKey(decodeURIComponent(number), key);
  if (!order) notFound();

  const isNew = sp.nou === "1";
  const unpaidCard =
    order.paymentMethod === "card" && !order.paidAt && order.status !== "cancelled";
  // Dreptul de retragere: calculat în baza de date (vezi getOrderByKey).
  const withinWindow = order.withdrawalOpen;
  const canWithdraw =
    !order.withdrawalRequestedAt &&
    !["cancelled", "refunded", "failed"].includes(order.status) &&
    withinWindow;
  const b = order.billing ?? {};
  const s = order.shipping ?? {};
  const addr = (a: typeof b) =>
    [
      a.firstName && `${a.firstName} ${a.lastName ?? ""}`,
      a.address1,
      [a.city, a.state].filter(Boolean).join(", "),
      a.postcode,
    ]
      .filter(Boolean)
      .join("\n");

  return (
    <div className="flex max-w-4xl flex-col gap-8 pt-4 pb-10">
      {isNew ? <ClearCart /> : null}
      <header className="flex flex-col gap-2">
        <p className="text-moss text-sm">Comanda nr. {order.number}</p>
        <h1 className="text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.02] font-semibold">
          {unpaidCard
            ? "Comanda așteaptă plata"
            : isNew
              ? "Mulțumim! Am primit comanda."
              : (STATUS_LABEL[order.status] ?? order.status)}
        </h1>
        <p className="text-moss">
          Plasată pe {dateFmt.format(order.createdAt)} · Status:{" "}
          {STATUS_LABEL[order.status] ?? order.status}
        </p>
        {isNew && !unpaidCard ? (
          <p className="bg-glow-soft mt-2 rounded-xl px-4 py-3 text-sm">
            Îți trimitem confirmarea pe {order.email}. Păstrează linkul acestei pagini ca să vezi
            oricând comanda.
          </p>
        ) : null}
        {sp.eroare_plata ? (
          <p role="alert" className="text-alert text-sm">
            Plata nu a putut fi inițiată. Încearcă din nou peste câteva minute.
          </p>
        ) : null}
        {unpaidCard ? (
          <form action={retryCardPayment.bind(null, order.number, key)} className="mt-2">
            <button className="capsule bg-ink text-porcelain h-11 px-5 text-sm font-medium">
              Plătește cu cardul {formatPrice(order.total)}
            </button>
          </form>
        ) : null}
      </header>

      <section className="plate p-6 sm:p-8">
        <h2 className="mb-4 text-lg font-semibold">Produse</h2>
        <ul className="divide-lichen/70 divide-y">
          {order.items.map((i) => (
            <li key={i.id} className="tabular flex justify-between gap-4 py-3 text-sm">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span className="font-medium whitespace-nowrap">{formatPrice(i.total)}</span>
            </li>
          ))}
        </ul>
        <dl className="tabular border-lichen mt-3 flex flex-col gap-1 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-moss">Livrare</dt>
            <dd>{Number(order.shippingTotal) ? formatPrice(order.shippingTotal) : "Gratuită"}</dd>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <dt>Total</dt>
            <dd>{formatPrice(order.total)}</dd>
          </div>
          <div className="text-moss flex justify-between">
            <dt>Plată</dt>
            <dd>
              {order.paymentMethodTitle}
              {order.paidAt ? " — plătită" : ""}
            </dd>
          </div>
        </dl>
        {order.shipments.length ? (
          <div className="bg-glow-soft mt-4 rounded-2xl px-4 py-3 text-sm">
            <p className="font-medium">Coletul a plecat spre tine</p>
            {order.shipments.map((s) => (
              <p key={s.awb}>
                {s.courier}, AWB {s.awb}
                {s.trackingUrl ? (
                  <>
                    {" · "}
                    <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="underline">
                      urmărește coletul
                    </a>
                  </>
                ) : null}
              </p>
            ))}
          </div>
        ) : null}
        {order.hasInvoice ? (
          <a
            href={`/comanda/${encodeURIComponent(order.number)}/factura/?cheie=${encodeURIComponent(key)}`}
            className="capsule mt-4 inline-flex h-10 items-center px-4 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-lichen)]"
          >
            Descarcă factura (PDF)
          </a>
        ) : null}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="plate p-6">
          <h2 className="mb-2 font-semibold">Facturare</h2>
          <p className="text-moss text-sm whitespace-pre-line">
            {b.company ? `${b.company}${b.cui ? ` (CUI ${b.cui})` : ""}\n` : ""}
            {addr(b)}
          </p>
        </div>
        <div className="plate p-6">
          <h2 className="mb-2 font-semibold">Livrare</h2>
          <p className="text-moss text-sm whitespace-pre-line">{addr(s)}</p>
        </div>
      </section>

      <section className="plate flex flex-col gap-3 p-6 sm:p-8" id="retragere">
        <h2 className="text-lg font-semibold">Retragere din contract</h2>
        {order.withdrawalRequestedAt ? (
          <p className="bg-glow-soft rounded-xl px-4 py-3 text-sm">
            Ai solicitat retragerea pe {dateFmt.format(order.withdrawalRequestedAt)}. Te contactăm
            pentru returnarea produselor și rambursare.
          </p>
        ) : canWithdraw ? (
          <form
            action={requestWithdrawal.bind(null, order.number, key)}
            className="flex flex-col gap-3"
          >
            <p className="text-moss text-sm">
              Poți renunța la comandă în 14 zile de la primirea produselor, fără să motivezi
              decizia, în condițiile legii. Produsele desigilate care nu pot fi returnate din motive
              de igienă sau sănătate sunt excepții.
            </p>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Motiv (opțional)
              <textarea
                name="motiv"
                rows={2}
                maxLength={1000}
                className="rounded-xl bg-white px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none"
              />
            </label>
            <button className="capsule border-ink hover:bg-ink hover:text-porcelain h-11 w-fit border px-5 text-sm font-medium">
              Mă retrag din contract
            </button>
          </form>
        ) : (
          <p className="text-moss text-sm">
            Termenul de retragere pentru această comandă a expirat.
          </p>
        )}
      </section>

      <Link href="/" className="text-moss w-fit underline underline-offset-4">
        Înapoi la magazin
      </Link>
    </div>
  );
}
