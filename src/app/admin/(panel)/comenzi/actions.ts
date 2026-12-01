"use server";

import { and, eq, isNotNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { ORDER_STATUSES } from "@/lib/admin/orders";
import { countLabel } from "@/lib/format";
import { requireAdmin } from "@/lib/auth/session";
import { cleanTrackingUrl, notifyShipment } from "@/lib/shipping";
import { autoInvoice, issueInvoice, resolveUncertain, reverseInvoice } from "@/lib/invoicing";

const VALID = new Set<string>(ORDER_STATUSES.map((s) => s.key));
const RELEASES_STOCK = new Set(["cancelled", "refunded", "failed"]);

/** Schimbă statusul comenzii; la anulare poate repune produsele în stoc. */
export async function updateOrderStatus(orderId: number, form: FormData) {
  const admin = await requireAdmin(["owner", "orders"]);
  const status = String(form.get("status") ?? "");
  const restock = form.get("restock") === "on";
  if (!VALID.has(status)) redirect(`/admin/comenzi/${orderId}/?eroare=status`);

  let completedNow = false;
  await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: eq(schema.orders.id, orderId),
      with: { items: true },
    });
    if (!order || order.status === status) return;
    completedNow = status === "completed";

    const now = new Date();
    await tx
      .update(schema.orders)
      .set({
        status,
        completedAt: status === "completed" ? (order.completedAt ?? now) : order.completedAt,
        updatedAt: now,
      })
      .where(eq(schema.orders.id, orderId));

    // Stocul se eliberează o singură dată (meta.stockReleased) și se rezervă din nou
    // dacă o comandă anulată e reactivată. Doar pentru comenzile plasate pe site-ul nou.
    const meta = (order.meta ?? {}) as Record<string, unknown>;
    const released = meta.stockReleased === true;
    let direction = 0;
    if (order.source === "site") {
      if (restock && RELEASES_STOCK.has(status) && !released) direction = 1;
      else if (!RELEASES_STOCK.has(status) && released) direction = -1;
    }
    let moved = 0;
    if (direction) {
      for (const i of order.items) {
        if (!i.productId) continue;
        const qty = i.quantity * direction;
        const r = await tx
          .update(schema.products)
          .set({
            stockQuantity: sql`${schema.products.stockQuantity} + ${qty}`,
            stockStatus: sql`case when ${schema.products.stockQuantity} + ${qty} > 0 then 'instock'::stock_status else 'outofstock'::stock_status end`,
          })
          .where(
            and(
              eq(schema.products.id, i.productId),
              eq(schema.products.manageStock, true),
              isNotNull(schema.products.stockQuantity),
            ),
          )
          .returning({ id: schema.products.id });
        moved += r.length;
      }
      await tx
        .update(schema.orders)
        .set({ meta: { ...meta, stockReleased: direction === 1 } })
        .where(eq(schema.orders.id, orderId));
    }
    const label = ORDER_STATUSES.find((s) => s.key === status)?.label ?? status;
    await tx.insert(schema.orderNotes).values({
      orderId,
      author: admin.name,
      note: [
        `Status schimbat în „${label}”.`,
        moved
          ? `${direction === 1 ? "Repus în stoc" : "Rezervat din nou din stoc"}: ${countLabel(moved, "produs", "produse")}.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
  });
  if (completedNow) await autoInvoice(orderId, "completed");
  redirect(`/admin/comenzi/${orderId}/?salvat=1`);
}

/** Emite factura manual (sau o reemite după o eroare). */
export async function issueInvoiceAction(orderId: number) {
  const admin = await requireAdmin(["owner", "orders"]);
  const r = await issueInvoice(orderId, { by: admin.name });
  redirect(
    `/admin/comenzi/${orderId}/?${r.ok ? "factura=emisa" : `eroare_factura=${encodeURIComponent(r.reason)}`}`,
  );
}

export async function reverseInvoiceAction(orderId: number, invoiceId: number, form: FormData) {
  const admin = await requireAdmin(["owner", "orders"]);
  if (form.get("confirm") !== "on") {
    redirect(
      `/admin/comenzi/${orderId}/?eroare_factura=${encodeURIComponent("Bifează confirmarea pentru stornare.")}`,
    );
  }
  const r = await reverseInvoice(invoiceId, admin.name);
  redirect(
    `/admin/comenzi/${orderId}/?${r.ok ? "factura=stornata" : `eroare_factura=${encodeURIComponent(r.reason)}`}`,
  );
}

/** Factură „incertă”: după verificarea în SmartBill. */
export async function resolveInvoiceAction(orderId: number, invoiceId: number, form: FormData) {
  const admin = await requireAdmin(["owner", "orders"]);
  const series = String(form.get("series") ?? "")
    .trim()
    .toUpperCase();
  const number = String(form.get("number") ?? "").trim();
  if (form.get("outcome") === "found") {
    if (!series || !/^\d{1,10}$/.test(number)) {
      redirect(
        `/admin/comenzi/${orderId}/?eroare_factura=${encodeURIComponent("Completează seria și numărul facturii din SmartBill.")}`,
      );
    }
    await resolveUncertain(invoiceId, admin.name, { found: true, series, number });
  } else {
    await resolveUncertain(invoiceId, admin.name, { found: false });
  }
  redirect(`/admin/comenzi/${orderId}/`);
}

export async function addOrderNote(orderId: number, form: FormData) {
  const admin = await requireAdmin(["owner", "orders"]);
  const note = String(form.get("note") ?? "")
    .trim()
    .slice(0, 2000);
  if (note) {
    await db.insert(schema.orderNotes).values({ orderId, author: admin.name, note });
  }
  redirect(`/admin/comenzi/${orderId}/`);
}

/** AWB introdus manual (orice curier); opțional anunță clientul. */
export async function addShipmentAction(orderId: number, form: FormData) {
  const admin = await requireAdmin(["owner", "orders"]);
  const courier = String(form.get("courier") ?? "")
    .trim()
    .slice(0, 60);
  const awb = String(form.get("awb") ?? "")
    .replace(/\s+/g, "")
    .slice(0, 80);
  const rawUrl = String(form.get("trackingUrl") ?? "");
  const trackingUrl = cleanTrackingUrl(rawUrl);
  const back = `/admin/comenzi/${orderId}/`;
  if (!courier || !/^[A-Za-z0-9-]{4,80}$/.test(awb)) {
    redirect(
      `${back}?eroare_awb=${encodeURIComponent("Alege curierul și completează numărul AWB.")}`,
    );
  }
  if (rawUrl.trim() && !trackingUrl) {
    redirect(
      `${back}?eroare_awb=${encodeURIComponent("Linkul de urmărire trebuie să înceapă cu https://")}`,
    );
  }
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) });
  if (!order) redirect("/admin/comenzi/");
  const [shipment] = await db
    .insert(schema.shipments)
    .values({
      orderId,
      courier,
      awb,
      trackingUrl,
      codAmount: order.paymentMethod === "cod" && !order.paidAt ? order.total : null,
      createdBy: admin.name,
    })
    .returning();
  let notified = false;
  if (form.get("notify") === "on") {
    notified = await notifyShipment(shipment, order);
    if (notified) {
      await db
        .update(schema.shipments)
        .set({ notifiedAt: new Date() })
        .where(eq(schema.shipments.id, shipment.id));
    }
  }
  await db.insert(schema.orderNotes).values({
    orderId,
    author: admin.name,
    note: `AWB ${courier} ${awb} adăugat.${notified ? " Clientul a fost anunțat pe e-mail." : ""}`,
  });
  redirect(`${back}?awb=1`);
}

export async function cancelShipmentAction(orderId: number, shipmentId: number) {
  const admin = await requireAdmin(["owner", "orders"]);
  const [s] = await db
    .update(schema.shipments)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(schema.shipments.id, shipmentId), eq(schema.shipments.orderId, orderId)))
    .returning();
  if (s) {
    await db
      .insert(schema.orderNotes)
      .values({ orderId, author: admin.name, note: `AWB ${s.courier} ${s.awb} anulat.` });
  }
  redirect(`/admin/comenzi/${orderId}/`);
}
