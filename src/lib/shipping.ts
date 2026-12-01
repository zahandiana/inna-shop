import "server-only";
import type { schema } from "@/db";
import { formatPrice } from "@/lib/format";
import { sendMail } from "@/lib/mail";

export const COURIERS = [
  "Sameday",
  "FAN Courier",
  "Cargus",
  "DPD",
  "GLS",
  "Poșta Română",
  "Altul",
] as const;

const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Un link de urmărire e acceptat doar dacă e http(s) (se trimite clientului). */
export function cleanTrackingUrl(raw: string) {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function notifyShipment(
  shipment: typeof schema.shipments.$inferSelect,
  order: {
    number: string;
    email: string | null;
    orderKey: string | null;
    billing: { firstName?: string } | null;
  },
) {
  if (!order.email) return false;
  const name = order.billing?.firstName ?? "";
  const link = order.orderKey
    ? `${siteUrl()}/comanda/${encodeURIComponent(order.number)}/?cheie=${encodeURIComponent(order.orderKey)}`
    : null;
  const text = `Bună${name ? `, ${name}` : ""}!

Comanda ta nr. ${order.number} a plecat spre tine prin ${shipment.courier}.
Număr AWB: ${shipment.awb}
${shipment.trackingUrl ? `Urmărește coletul: ${shipment.trackingUrl}\n` : ""}${
    shipment.codAmount && Number(shipment.codAmount) > 0
      ? `De plată la livrare (ramburs): ${formatPrice(shipment.codAmount)}\n`
      : ""
  }${link ? `\nDetaliile comenzii: ${link}\n` : ""}
Mulțumim,
Inna Shop`;
  return sendMail({
    to: order.email,
    subject: `Comanda nr. ${order.number} a fost expediată`,
    text,
  });
}

/** Colete Online: se activează după conectarea contului (vezi README). */
export const coleteOnlineConfigured = () =>
  Boolean(process.env.COLETE_ONLINE_CLIENT_ID && process.env.COLETE_ONLINE_CLIENT_SECRET);
