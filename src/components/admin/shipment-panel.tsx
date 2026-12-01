import type { schema } from "@/db";
import { formatPrice } from "@/lib/format";
import { COURIERS, coleteOnlineConfigured } from "@/lib/shipping";
import { addShipmentAction, cancelShipmentAction } from "@/app/admin/(panel)/comenzi/actions";

type Shipment = typeof schema.shipments.$inferSelect;
const field =
  "h-10 w-full rounded-xl bg-white px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]";

/** Secțiunea „Livrare (AWB)” din pagina comenzii (admin). */
export function ShipmentPanel({
  orderId,
  shipments,
  error,
  flash,
}: {
  orderId: number;
  shipments: Shipment[];
  error?: string;
  flash?: boolean;
}) {
  const active = shipments.filter((s) => s.status === "active");
  const cancelled = shipments.filter((s) => s.status !== "active");
  return (
    <section className="bg-porcelain flex flex-col gap-3 rounded-[1.5rem] p-6 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)]">
      <h2 className="text-lg font-semibold">Livrare (AWB)</h2>
      {flash ? (
        <p role="status" className="bg-glow-soft rounded-xl px-3 py-2">
          AWB-ul a fost salvat.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-alert rounded-xl bg-[#f8d9d2] px-3 py-2">
          {error}
        </p>
      ) : null}

      {active.map((s) => (
        <div key={s.id} className="flex items-start justify-between gap-3">
          <p>
            <span className="font-semibold">
              {s.courier} {s.awb}
            </span>
            <span className="text-moss block text-xs">
              {s.codAmount && Number(s.codAmount) > 0
                ? `Ramburs ${formatPrice(s.codAmount)}`
                : "Fără ramburs"}
              {s.notifiedAt ? " · client anunțat" : ""}
            </span>
            {s.trackingUrl ? (
              <a
                href={s.trackingUrl}
                target="_blank"
                rel="noreferrer"
                className="text-moss text-xs underline"
              >
                Urmărire
              </a>
            ) : null}
          </p>
          <form action={cancelShipmentAction.bind(null, orderId, s.id)}>
            <button className="text-moss text-xs underline">Anulează</button>
          </form>
        </div>
      ))}

      <details open={!active.length} className="border-lichen border-t pt-3">
        <summary className="cursor-pointer font-medium select-none">
          {active.length ? "Adaugă încă un AWB" : "Adaugă AWB"}
        </summary>
        <form action={addShipmentAction.bind(null, orderId)} className="mt-3 flex flex-col gap-2">
          <select name="courier" aria-label="Curier" required defaultValue="" className={field}>
            <option value="" disabled>
              Curier
            </option>
            {COURIERS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            name="awb"
            required
            aria-label="Număr AWB"
            placeholder="Număr AWB"
            className={field}
          />
          <input
            name="trackingUrl"
            type="url"
            aria-label="Link de urmărire"
            placeholder="Link de urmărire (opțional)"
            className={field}
          />
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              name="notify"
              defaultChecked
              className="accent-ink mt-0.5 size-4"
            />
            Trimite clientului e-mail cu AWB-ul
          </label>
          <button className="capsule bg-ink text-porcelain h-10 text-sm font-medium">
            Salvează AWB-ul
          </button>
        </form>
        <p className="text-moss mt-2 text-xs">
          {coleteOnlineConfigured()
            ? "Colete Online e configurat; generarea automată a AWB-ului se activează după verificarea integrării."
            : "După conectarea Colete Online, AWB-ul se va genera de aici, cu un clic."}
        </p>
      </details>

      {cancelled.length ? (
        <p className="text-moss text-xs">
          Anulate: {cancelled.map((s) => `${s.courier} ${s.awb}`).join(", ")}
        </p>
      ) : null}
    </section>
  );
}
