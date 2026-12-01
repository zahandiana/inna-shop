"use server";

import { after } from "next/server";
import { autoInvoice } from "@/lib/invoicing";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { getOrderByKey, orderUrl, sendOrderEmails } from "@/lib/checkout/orders";
import { CheckoutSchema, placeOrder } from "@/lib/checkout/place-order";
import { startCardPayment } from "@/lib/payments/netopia";

export type CheckoutState = {
  errors?: Record<string, string>;
  message?: string;
  redirectTo?: string;
};

export async function submitCheckout(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { message: "Date invalide. Reîncarcă pagina." };
  }
  const parsed = CheckoutSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[i.path.join(".")] ??= i.message;
    return { errors, message: "Verifică câmpurile marcate." };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const result = await placeOrder(parsed.data, ip);
  if (!result.ok) return { errors: result.errors, message: result.message };

  if (result.payment === "card") {
    const pay = await startCardPayment(result.orderId);
    if (!pay.ok) {
      return {
        message: `Comanda nr. ${result.number} a fost înregistrată, dar plata nu a putut fi inițiată (${pay.error}). Poți reîncerca din pagina comenzii.`,
        redirectTo: orderUrl(result.number, result.orderKey) + "&nou=1",
      };
    }
    return { redirectTo: pay.paymentUrl };
  }

  const order = await getOrderByKey(result.number, result.orderKey);
  if (order) await sendOrderEmails(order);
  after(() => autoInvoice(result.orderId, "placed"));
  return { redirectTo: orderUrl(result.number, result.orderKey) + "&nou=1" };
}

/** Butonul de retragere din contract (OUG 18/2026): înregistrează cererea clientului. */
export async function requestWithdrawal(number: string, key: string, form: FormData) {
  const order = await getOrderByKey(number, key);
  if (!order || order.withdrawalRequestedAt || order.status === "cancelled") return;
  const reason = String(form.get("motiv") ?? "").slice(0, 1000);
  await db.transaction(async (tx) => {
    await tx
      .update(schema.orders)
      .set({ withdrawalRequestedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.orders.id, order.id));
    await tx.insert(schema.orderNotes).values({
      orderId: order.id,
      author: "client",
      customerNote: true,
      note: `Clientul a solicitat retragerea din contract.${reason ? ` Motiv: ${reason}` : ""}`,
    });
  });
  redirect(orderUrl(number, key) + "&retragere=1");
}

/** Reîncearcă plata cu cardul pentru o comandă neplătită. */
export async function retryCardPayment(number: string, key: string) {
  const order = await getOrderByKey(number, key);
  if (!order || order.paidAt || order.paymentMethod !== "card" || order.status === "cancelled")
    return;
  const pay = await startCardPayment(order.id);
  if (pay.ok) redirect(pay.paymentUrl);
  redirect(orderUrl(number, key) + "&eroare_plata=1");
}
