import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatPrice } from "@/lib/format";
import { sendMail } from "@/lib/mail";

/** Comanda vizibilă public doar cu cheia privată din link. */
export async function getOrderByKey(number: string, key: string) {
  if (!key || key.length < 16) return null;
  return db.query.orders.findFirst({
    where: and(eq(schema.orders.number, number), eq(schema.orders.orderKey, key)),
    extras: {
      // 14 zile de la livrare; fără dată de livrare: 21 de zile de la plasare (marjă pentru transport).
      withdrawalOpen: sql<boolean>`case when ${schema.orders.completedAt} is not null
        then ${schema.orders.completedAt} > now() - interval '14 days'
        else ${schema.orders.createdAt} > now() - interval '21 days' end`.as("withdrawal_open"),
      hasInvoice:
        sql<boolean>`exists (select 1 from invoices i where i.order_id = ${schema.orders.id}
        and i.kind = 'invoice' and i.status = 'issued')`.as("has_invoice"),
    },
    with: {
      items: { orderBy: asc(schema.orderItems.id) },
      shipments: {
        where: eq(schema.shipments.status, "active"),
        columns: { courier: true, awb: true, trackingUrl: true },
      },
    },
  });
}

export type OrderForMail = NonNullable<Awaited<ReturnType<typeof getOrderByKey>>>;

export const STATUS_LABEL: Record<string, string> = {
  pending: "În așteptarea plății",
  processing: "În procesare",
  "on-hold": "În așteptare",
  completed: "Finalizată",
  cancelled: "Anulată",
  refunded: "Rambursată",
  failed: "Plată eșuată",
  "withdrawal-requested": "Retragere solicitată",
};

const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const orderUrl = (number: string, key: string) =>
  `/comanda/${encodeURIComponent(number)}/?cheie=${encodeURIComponent(key)}`;

export async function sendOrderEmails(order: OrderForMail) {
  const lines = order.items
    .map((i) => `- ${i.quantity} × ${i.name} — ${formatPrice(i.total)}`)
    .join("\n");
  const link = siteUrl() + orderUrl(order.number, order.orderKey!);
  const name = order.billing?.firstName ?? "";
  const text = `Bună${name ? `, ${name}` : ""}!

Am primit comanda ta nr. ${order.number}.

${lines}
Livrare: ${formatPrice(order.shippingTotal)}
Total: ${formatPrice(order.total)}
Plată: ${order.paymentMethodTitle}

Poți vedea oricând comanda (și o poți anula în 14 zile, în condițiile legii) aici:
${link}

Mulțumim,
Inna Shop`;

  await sendMail({ to: order.email!, subject: `Comanda ta nr. ${order.number}`, text });
  const notify = process.env.SHOP_NOTIFY_EMAIL;
  if (notify) {
    await sendMail({
      to: notify,
      subject: `Comandă nouă nr. ${order.number} — ${formatPrice(order.total)}`,
      text: `${lines}\n\nTotal: ${formatPrice(order.total)}\nAdmin: ${siteUrl()}/admin/comenzi/${order.id}/`,
    });
  }
}
