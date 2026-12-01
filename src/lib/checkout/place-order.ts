import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { Address } from "@/db/schema";
import { getPaymentMethods, getShippingConfig, shippingFor } from "./config";

const phoneRe =
  /^(\+?40|0)\s?7\d{2}[\s.-]?\d{3}[\s.-]?\d{3}$|^(\+?40|0)\s?[23]\d{1,2}[\s.-]?\d{3}[\s.-]?\d{3,4}$/;

/** Validare CUI/CIF românesc cu cifra de control (cheia 753217532). */
export function isValidCui(input: string): boolean {
  const c = input.toUpperCase().replace(/^RO/, "").replace(/\s/g, "");
  if (!/^\d{2,10}$/.test(c)) return false;
  const body = c.slice(0, -1).padStart(9, "0");
  const key = "753217532";
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(body[i]) * Number(key[i]);
  const k = (sum * 10) % 11;
  return (k === 10 ? 0 : k) === Number(c.at(-1));
}

const AddressSchema = z.object({
  firstName: z.string().trim().min(1, "Completează prenumele.").max(80),
  lastName: z.string().trim().min(1, "Completează numele.").max(80),
  address1: z.string().trim().min(5, "Adresa e prea scurtă.").max(200),
  city: z.string().trim().min(2, "Completează localitatea.").max(80),
  state: z.string().trim().min(2, "Alege județul.").max(40),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Codul poștal are 6 cifre.")
    .or(z.literal("")),
});

export const CheckoutSchema = z
  .object({
    email: z.email("Adresă de e-mail invalidă.").max(320),
    phone: z.string().trim().regex(phoneRe, "Număr de telefon invalid (ex. 0722 123 456)."),
    billing: AddressSchema,
    isCompany: z.boolean(),
    company: z.string().trim().max(120).optional(),
    cui: z.string().trim().max(20).optional(),
    regCom: z.string().trim().max(40).optional(),
    shipToDifferent: z.boolean(),
    shipping: AddressSchema.partial().optional(),
    note: z.string().trim().max(1000).optional(),
    payment: z.enum(["cod", "card"]),
    acceptTerms: z.literal(true, { error: "Trebuie să accepți termenii și condițiile." }),
    items: z
      .array(
        z.object({ productId: z.number().int().positive(), qty: z.number().int().min(1).max(99) }),
      )
      .min(1, "Coșul este gol.")
      .max(100),
  })
  .superRefine((d, ctx) => {
    if (d.isCompany) {
      if (!d.company)
        ctx.addIssue({
          code: "custom",
          path: ["company"],
          message: "Completează denumirea firmei.",
        });
      if (!d.cui || !isValidCui(d.cui))
        ctx.addIssue({ code: "custom", path: ["cui"], message: "CUI invalid — verifică cifrele." });
    }
    if (d.shipToDifferent) {
      const r = AddressSchema.safeParse(d.shipping ?? {});
      if (!r.success)
        for (const i of r.error.issues)
          ctx.addIssue({ code: "custom", path: ["shipping", ...i.path], message: i.message });
    }
  });

export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export type PlaceOrderResult =
  | {
      ok: true;
      number: string;
      orderKey: string;
      orderId: number;
      total: string;
      payment: "cod" | "card";
    }
  | { ok: false; errors: Record<string, string>; message: string };

const toAddress = (a: Partial<z.infer<typeof AddressSchema>>, extra: Address = {}): Address => ({
  firstName: a.firstName,
  lastName: a.lastName,
  address1: a.address1,
  city: a.city,
  state: a.state,
  postcode: a.postcode || undefined,
  country: "RO",
  ...extra,
});

const money = (n: number) => n.toFixed(2);

/**
 * Plasează comanda: prețurile, stocul și livrarea se recalculează pe server (coșul din browser
 * nu e de încredere), apoi totul se scrie într-o singură tranzacție.
 */
export async function placeOrder(
  input: CheckoutInput,
  ip: string | null,
): Promise<PlaceOrderResult> {
  const methods = await getPaymentMethods();
  if (!methods.some((m) => m.id === input.payment)) {
    return {
      ok: false,
      errors: { payment: "Metoda de plată nu e disponibilă." },
      message: "Alege altă metodă de plată.",
    };
  }

  // Cantități cumulate per produs (dacă același produs apare de două ori).
  const qty = new Map<number, number>();
  for (const i of input.items)
    qty.set(i.productId, Math.min(99, (qty.get(i.productId) ?? 0) + i.qty));

  const rows = await db
    .select({
      id: schema.products.id,
      name: schema.products.name,
      sku: schema.products.sku,
      price: schema.products.price,
      status: schema.products.status,
      stockStatus: schema.products.stockStatus,
      manageStock: schema.products.manageStock,
      stockQuantity: schema.products.stockQuantity,
    })
    .from(schema.products)
    .where(inArray(schema.products.id, [...qty.keys()]));
  const byId = new Map(rows.map((r) => [r.id, r]));

  const problems: string[] = [];
  for (const [id, q] of qty) {
    const p = byId.get(id);
    if (!p || p.status !== "publish" || !p.price)
      problems.push("Un produs din coș nu mai este disponibil.");
    else if (p.stockStatus === "outofstock") problems.push(`„${p.name}” nu mai este în stoc.`);
    else if (p.manageStock && p.stockQuantity !== null && q > p.stockQuantity)
      problems.push(
        p.stockQuantity === 1
          ? `Din „${p.name}” mai este doar o bucată.`
          : `Din „${p.name}” mai sunt doar ${p.stockQuantity} bucăți.`,
      );
  }
  if (problems.length)
    return { ok: false, errors: { items: problems.join(" ") }, message: problems[0] };

  const lines = [...qty].map(([id, q]) => {
    const p = byId.get(id)!;
    const unit = Number(p.price);
    return { product: p, qty: q, unit, total: unit * q };
  });
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const shipping = shippingFor(await getShippingConfig(), subtotal);
  if (!shipping) {
    return {
      ok: false,
      errors: {},
      message: "Livrarea nu este configurată încă. Te rugăm să ne contactezi telefonic.",
    };
  }
  const total = subtotal + shipping.cost;

  const billing = toAddress(input.billing, {
    email: input.email.toLowerCase(),
    phone: input.phone,
    ...(input.isCompany
      ? {
          company: input.company,
          cui: input.cui?.replace(/\s/g, "").toUpperCase(),
          regCom: input.regCom || undefined,
        }
      : {}),
  });
  const shippingAddr = input.shipToDifferent
    ? toAddress(input.shipping ?? {})
    : toAddress(input.billing);
  const orderKey = randomBytes(18).toString("base64url");
  const email = input.email.toLowerCase();

  const order = await db
    .transaction(async (tx) => {
      // Numerotare continuă după comenzile din WordPress; lacăt ca două comenzi simultane să nu
      // primească același număr.
      await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
      const [{ next }] = (
        await tx.execute<{ next: string }>(
          sql`select (coalesce(max(number::bigint), 1000) + 1)::text as next from orders where number ~ '^[0-9]+$'`,
        )
      ).rows;

      // Stoc: scădere atomică doar unde se urmărește cantitatea.
      for (const l of lines) {
        if (!l.product.manageStock || l.product.stockQuantity === null) continue;
        const updated = await tx
          .update(schema.products)
          .set({
            stockQuantity: sql`${schema.products.stockQuantity} - ${l.qty}`,
            stockStatus: sql`case when ${schema.products.stockQuantity} - ${l.qty} <= 0 then 'outofstock'::stock_status else ${schema.products.stockStatus} end`,
          })
          .where(
            and(
              eq(schema.products.id, l.product.id),
              sql`${schema.products.stockQuantity} >= ${l.qty}`,
            ),
          )
          .returning({ id: schema.products.id });
        if (!updated.length) throw new StockError(l.product.name);
      }

      const existing = await tx.query.customers.findFirst({
        where: eq(schema.customers.email, email),
      });
      const customerId = existing
        ? existing.id
        : (
            await tx
              .insert(schema.customers)
              .values({
                email,
                firstName: billing.firstName,
                lastName: billing.lastName,
                phone: input.phone,
                billing,
                shipping: shippingAddr,
              })
              .returning({ id: schema.customers.id })
          )[0].id;

      const [o] = await tx
        .insert(schema.orders)
        .values({
          number: next,
          status: input.payment === "cod" ? "processing" : "pending",
          currency: "RON",
          customerId,
          email,
          billing,
          shipping: shippingAddr,
          paymentMethod: input.payment,
          paymentMethodTitle: methods.find((m) => m.id === input.payment)!.title,
          total: money(total),
          totalTax: "0.00",
          shippingTotal: money(shipping.cost),
          discountTotal: "0.00",
          shippingLines: [
            { method_id: shipping.id, method_title: shipping.title, total: money(shipping.cost) },
          ],
          customerNote: input.note || null,
          orderKey,
          source: "site",
          ip,
        })
        .returning({ id: schema.orders.id, number: schema.orders.number });

      await tx.insert(schema.orderItems).values(
        lines.map((l) => ({
          orderId: o.id,
          productId: l.product.id,
          name: l.product.name,
          sku: l.product.sku,
          quantity: l.qty,
          price: money(l.unit),
          subtotal: money(l.total),
          total: money(l.total),
          totalTax: "0.00",
        })),
      );
      await tx.insert(schema.orderNotes).values({
        orderId: o.id,
        author: "system",
        note: `Comandă plasată pe site (${input.payment === "cod" ? "ramburs" : "card online"}).`,
      });
      return o;
    })
    .catch((e: unknown) => {
      if (e instanceof StockError) return e;
      throw e;
    });

  if (order instanceof StockError) {
    return { ok: false, errors: { items: order.message }, message: order.message };
  }
  return {
    ok: true,
    number: order.number,
    orderKey,
    orderId: order.id,
    total: money(total),
    payment: input.payment,
  };
}

class StockError extends Error {
  constructor(name: string) {
    super(`Stocul pentru „${name}” s-a schimbat între timp. Verifică din nou coșul.`);
  }
}
