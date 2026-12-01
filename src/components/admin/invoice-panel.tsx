import type { schema } from "@/db";
import { getInvoicingConfig } from "@/lib/invoicing/config";
import { invoiceLabel } from "@/lib/invoicing";
import { formatPrice } from "@/lib/format";
import {
  issueInvoiceAction,
  resolveInvoiceAction,
  reverseInvoiceAction,
} from "@/app/admin/(panel)/comenzi/actions";

type Invoice = typeof schema.invoices.$inferSelect;
const dateFmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short" });
const card =
  "bg-porcelain flex flex-col gap-3 rounded-[1.5rem] p-6 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]";
const btn = "capsule h-10 px-4 text-sm font-medium";
const field = "h-10 rounded-xl bg-white px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]";

/** Secțiunea „Factură” din pagina comenzii (admin). */
export function InvoicePanel({
  orderId,
  orderStatus,
  source,
  invoices,
  legacy,
  error,
  flash,
}: {
  orderId: number;
  orderStatus: string;
  source: string;
  invoices: Invoice[];
  /** factura din vechiul plugin WordPress, dacă există */
  legacy: [string, unknown][];
  error?: string;
  flash?: string;
}) {
  const cfg = getInvoicingConfig();
  const active = invoices.find(
    (i) => i.kind === "invoice" && ["issued", "uncertain", "pending", "failed"].includes(i.status),
  );
  const history = invoices.filter((i) => i !== active);
  const closed = ["cancelled", "refunded", "failed"].includes(orderStatus);
  // Comenzile din WordPress au fost facturate de vechiul plugin: nu le refacturăm de aici.
  const fromWordPress = source !== "site";

  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Factură</h2>
      {flash ? (
        <p role="status" className="bg-glow-soft rounded-xl px-3 py-2">
          {flash}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-alert rounded-xl bg-[#f8d9d2] px-3 py-2">
          {error}
        </p>
      ) : null}

      {!cfg.configured && !invoices.length ? (
        <p className="text-moss">
          Facturarea automată nu este conectată încă. După ce adaugi cheile SmartBill în
          configurare, facturile se emit singure și apar aici.
        </p>
      ) : null}

      {active?.status === "issued" ? (
        <div className="flex flex-col gap-3">
          <p>
            <span className="font-semibold">{invoiceLabel(active)}</span>
            <span className="text-moss block">
              Emisă {active.issuedAt ? dateFmt.format(active.issuedAt) : ""}
              {active.emailedAt ? " · trimisă clientului" : ""}
            </span>
          </p>
          <a
            href={`/admin/facturi/${active.id}/pdf/`}
            target="_blank"
            rel="noreferrer"
            className={`${btn} bg-ink text-porcelain flex items-center justify-center`}
          >
            Descarcă PDF
          </a>
          <details className="group">
            <summary className="text-moss cursor-pointer select-none">Stornează factura</summary>
            <form
              action={reverseInvoiceAction.bind(null, orderId, active.id)}
              className="mt-3 flex flex-col gap-2"
            >
              <p className="text-moss">
                SmartBill emite o factură storno (cu minus). Folosește-o la retur sau rambursare.
                După stornare poți emite o factură nouă, dacă e cazul.
              </p>
              <label className="flex items-start gap-2">
                <input type="checkbox" name="confirm" className="accent-ink mt-0.5 size-4" />
                Confirm stornarea facturii {invoiceLabel(active)}
              </label>
              <button className={`${btn} text-alert w-fit shadow-[inset_0_0_0_1px_currentColor]`}>
                Stornează
              </button>
            </form>
          </details>
        </div>
      ) : null}

      {active?.status === "uncertain" ? (
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-[#fff1c2] px-3 py-2">
            SmartBill nu a răspuns la timp, deci nu știm dacă factura s-a emis. Caută comanda în
            SmartBill (mențiunea „Comanda online nr. …”) și spune-ne ce ai găsit.
          </p>
          <form
            action={resolveInvoiceAction.bind(null, orderId, active.id)}
            className="flex flex-col gap-2"
          >
            <input type="hidden" name="outcome" value="found" />
            <div className="flex gap-2">
              <input
                name="series"
                placeholder="Serie"
                aria-label="Seria facturii"
                defaultValue={cfg.series}
                className={`${field} w-24`}
              />
              <input
                name="number"
                placeholder="Număr"
                aria-label="Numărul facturii"
                inputMode="numeric"
                className={`${field} flex-1`}
              />
            </div>
            <button className={`${btn} bg-ink text-porcelain`}>
              Am găsit-o, leag-o de comandă
            </button>
          </form>
          <form action={resolveInvoiceAction.bind(null, orderId, active.id)}>
            <input type="hidden" name="outcome" value="missing" />
            <button className={`${btn} w-full shadow-[inset_0_0_0_1px_var(--color-lichen)]`}>
              Nu există în SmartBill
            </button>
          </form>
        </div>
      ) : null}

      {active?.status === "pending" ? (
        <p className="text-moss">Factura se emite chiar acum…</p>
      ) : null}

      {fromWordPress && !active ? (
        <p className="text-moss">
          Comandă din WordPress: factura s-a emis acolo, nu se reemite de aici.
        </p>
      ) : null}

      {cfg.configured && !closed && !fromWordPress && (!active || active.status === "failed") ? (
        <form action={issueInvoiceAction.bind(null, orderId)} className="flex flex-col gap-2">
          {active?.status === "failed" ? (
            <p className="text-alert">
              Ultima încercare a eșuat ({active.attempts}): {active.error}
            </p>
          ) : (
            <p className="text-moss">
              {history.length ? "Comanda nu are o factură activă." : "Comanda nu are încă factură."}
            </p>
          )}
          <button className={`${btn} bg-ink text-porcelain`}>
            {active?.status === "failed" ? "Reîncearcă emiterea" : "Emite factura acum"}
          </button>
        </form>
      ) : null}

      {history.length ? (
        <ul className="divide-lichen/60 border-lichen flex flex-col divide-y border-t pt-1">
          {history.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {i.kind === "storno" ? "Storno " : ""}
                {invoiceLabel(i)}
                <span className="text-moss block text-xs">
                  {i.status === "reversed"
                    ? "stornată"
                    : i.kind === "storno"
                      ? formatPrice(i.total)
                      : i.status}
                </span>
              </span>
              {i.number ? (
                <a
                  href={`/admin/facturi/${i.id}/pdf/`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-moss underline"
                >
                  PDF
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {legacy.length ? (
        <div className="text-moss border-lichen border-t pt-2">
          <p className="text-xs">Din WordPress:</p>
          {legacy.map(([k, v]) => (
            <p key={k}>
              {k.replace(/^_/, "")}: {String(v)}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
