import "server-only";
import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendMail } from "@/lib/mail";
import { getInvoicingConfig } from "./config";
import { buildDraft, draftDifference, roDate } from "./draft";
import { InvoiceProviderError, smartbillIssue, smartbillPdf, smartbillReverse } from "./smartbill";

/**
 * Facturarea comenzilor. Reguli:
 * - o comandă are cel mult o factură activă (indexul unic invoices_one_active_idx);
 * - dacă SmartBill refuză explicit → „failed”, se poate reîncerca (automat sau din admin);
 * - dacă SmartBill nu răspunde → „uncertain”: nu se reîncearcă automat (risc de dublură);
 *   în admin se verifică în SmartBill și se marchează corespunzător.
 */
const { invoices } = schema;
const BLOCKING = ["pending", "issued", "uncertain"];
const NOT_INVOICEABLE = new Set(["cancelled", "refunded", "failed"]);
const MAX_AUTO_ATTEMPTS = 5;

export type IssueResult =
  { ok: true; invoice: typeof invoices.$inferSelect } | { ok: false; reason: string };

export const invoiceLabel = (i: { series: string | null; number: string | null }) =>
  i.series && i.number ? `${i.series} ${i.number}` : "—";

async function note(orderId: number, text: string, author = "facturare") {
  await db.insert(schema.orderNotes).values({ orderId, author, note: text });
}

async function loadOrder(orderId: number) {
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) });
  if (!order) return null;
  const items = await db
    .select({
      name: schema.orderItems.name,
      sku: schema.orderItems.sku,
      quantity: schema.orderItems.quantity,
      price: schema.orderItems.price,
      total: schema.orderItems.total,
      taxClass: schema.products.taxClass,
    })
    .from(schema.orderItems)
    .leftJoin(schema.products, eq(schema.products.id, schema.orderItems.productId))
    .where(eq(schema.orderItems.orderId, orderId))
    .orderBy(asc(schema.orderItems.id));
  return { ...order, items };
}

/** Rezervă dreptul de a emite factura (un singur proces o poate face). */
async function claim(orderId: number, total: string) {
  const [current] = await db
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.orderId, orderId),
        eq(invoices.kind, "invoice"),
        inArray(invoices.status, [...BLOCKING, "failed"]),
      ),
    )
    .orderBy(desc(invoices.id))
    .limit(1);
  if (current && BLOCKING.includes(current.status)) return { claimed: null, current };
  try {
    if (current) {
      const [row] = await db
        .update(invoices)
        .set({
          status: "pending",
          attempts: sql`${invoices.attempts} + 1`,
          error: null,
          updatedAt: new Date(),
        })
        .where(and(eq(invoices.id, current.id), eq(invoices.status, "failed")))
        .returning();
      return { claimed: row ?? null, current };
    }
    const [row] = await db
      .insert(invoices)
      .values({ orderId, provider: "smartbill", status: "pending", total, attempts: 1 })
      .returning();
    return { claimed: row, current: null };
  } catch (e) {
    if (
      (e as { cause?: { code?: string }; code?: string }).cause?.code === "23505" ||
      (e as { code?: string }).code === "23505"
    ) {
      return { claimed: null, current: null };
    }
    throw e;
  }
}

export async function issueInvoice(
  orderId: number,
  opts: { by?: string } = {},
): Promise<IssueResult> {
  const cfg = getInvoicingConfig();
  if (!cfg.configured)
    return { ok: false, reason: "Facturarea nu este conectată (lipsesc cheile SmartBill)." };
  const order = await loadOrder(orderId);
  if (!order) return { ok: false, reason: "Comanda nu există." };
  if (NOT_INVOICEABLE.has(order.status))
    return { ok: false, reason: "Comanda este anulată sau rambursată." };
  if (!order.items.length) return { ok: false, reason: "Comanda nu are produse." };
  if (order.source !== "site")
    return { ok: false, reason: "Comenzile din WordPress au fost facturate acolo." };

  const { claimed, current } = await claim(order.id, order.total);
  if (!claimed) {
    return current?.status === "issued"
      ? { ok: false, reason: `Comanda are deja factura ${invoiceLabel(current)}.` }
      : {
          ok: false,
          reason: "Factura este deja în curs de emitere sau trebuie verificată în SmartBill.",
        };
  }

  const draft = buildDraft(order, cfg);
  const diff = draftDifference(draft);
  if (Math.abs(diff) > 0.05) {
    const error = `Totalul facturii diferă de totalul comenzii cu ${diff.toFixed(2)} lei; verifică comanda.`;
    await db
      .update(invoices)
      .set({ status: "failed", error, updatedAt: new Date() })
      .where(eq(invoices.id, claimed.id));
    await note(order.id, `Factura nu a fost emisă: ${error}`);
    return { ok: false, reason: error };
  }

  try {
    const r = await smartbillIssue(draft, cfg);
    const [row] = await db
      .update(invoices)
      .set({
        status: "issued",
        series: r.series,
        number: r.number,
        request: r.request,
        error: null,
        issuedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, claimed.id))
      .returning();
    await note(
      order.id,
      `Factura ${invoiceLabel(row)} a fost emisă în SmartBill.`,
      opts.by ?? "facturare",
    );
    if (cfg.emailCustomer && order.email) await emailInvoice(row, order.email, order.number);
    return { ok: true, invoice: row };
  } catch (e) {
    const definite = e instanceof InvoiceProviderError && e.definite;
    const error = (e as Error).message;
    await db
      .update(invoices)
      .set({ status: definite ? "failed" : "uncertain", error, updatedAt: new Date() })
      .where(eq(invoices.id, claimed.id));
    await note(
      order.id,
      definite
        ? `Factura nu a fost emisă: ${error}`
        : `Nu știm dacă factura s-a emis (${error}). Verifică în SmartBill înainte de a reîncerca.`,
    );
    if (!(e instanceof InvoiceProviderError)) console.error("[facturare]", e);
    return { ok: false, reason: error };
  }
}

async function emailInvoice(inv: typeof invoices.$inferSelect, to: string, orderNumber: string) {
  try {
    const pdf = await getInvoicePdf(inv);
    const sent = await sendMail({
      to,
      subject: `Factura pentru comanda nr. ${orderNumber}`,
      text: `Bună!\n\nÎți trimitem atașat factura ${invoiceLabel(inv)} pentru comanda nr. ${orderNumber}.\n\nMulțumim,\nInna Shop`,
      attachments: [
        {
          filename: `Factura-${inv.series}-${inv.number}.pdf`,
          content: pdf,
          contentType: "application/pdf",
        },
      ],
    });
    if (sent)
      await db.update(invoices).set({ emailedAt: new Date() }).where(eq(invoices.id, inv.id));
  } catch (e) {
    console.error("[facturare] e-mailul cu factura nu a plecat:", (e as Error).message);
  }
}

export async function getInvoicePdf(inv: { series: string | null; number: string | null }) {
  if (!inv.series || !inv.number) throw new Error("Factura nu are serie și număr.");
  return smartbillPdf(inv.series, inv.number, getInvoicingConfig());
}

/** Stornează factura activă; comanda poate primi apoi o factură nouă. */
export async function reverseInvoice(invoiceId: number, by: string): Promise<IssueResult> {
  const cfg = getInvoicingConfig();
  if (!cfg.configured) return { ok: false, reason: "Facturarea nu este conectată." };
  const inv = await db.query.invoices.findFirst({ where: eq(invoices.id, invoiceId) });
  if (!inv || inv.kind !== "invoice" || inv.status !== "issued" || !inv.series || !inv.number) {
    return { ok: false, reason: "Doar o factură emisă poate fi stornată." };
  }
  try {
    const r = await smartbillReverse(inv.series, inv.number, roDate(), cfg);
    const storno = await db.transaction(async (tx) => {
      await tx
        .update(invoices)
        .set({ status: "reversed", updatedAt: new Date() })
        .where(eq(invoices.id, inv.id));
      const [row] = await tx
        .insert(invoices)
        .values({
          orderId: inv.orderId,
          provider: inv.provider,
          kind: "storno",
          status: "issued",
          series: r.series,
          number: r.number,
          total: inv.total ? (-Number(inv.total)).toFixed(2) : null,
          reversesId: inv.id,
          attempts: 1,
          issuedAt: new Date(),
        })
        .returning();
      return row;
    });
    await note(
      inv.orderId,
      `Factura ${invoiceLabel(inv)} a fost stornată prin ${invoiceLabel(storno)}.`,
      by,
    );
    return { ok: true, invoice: storno };
  } catch (e) {
    const error = (e as Error).message;
    await note(inv.orderId, `Stornarea facturii ${invoiceLabel(inv)} nu a reușit: ${error}`, by);
    return { ok: false, reason: error };
  }
}

/** Pentru o factură „incertă”, după verificarea în SmartBill. */
export async function resolveUncertain(
  invoiceId: number,
  by: string,
  outcome: { found: true; series: string; number: string } | { found: false },
) {
  const inv = await db.query.invoices.findFirst({ where: eq(invoices.id, invoiceId) });
  if (!inv || inv.status !== "uncertain") return;
  if (outcome.found) {
    await db
      .update(invoices)
      .set({
        status: "issued",
        series: outcome.series,
        number: outcome.number,
        error: null,
        issuedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, inv.id));
    await note(
      inv.orderId,
      `Factura ${outcome.series} ${outcome.number} a fost găsită în SmartBill și legată de comandă.`,
      by,
    );
  } else {
    await db
      .update(invoices)
      .set({ status: "failed", updatedAt: new Date() })
      .where(eq(invoices.id, inv.id));
    await note(inv.orderId, "Factura nu există în SmartBill; poate fi emisă din nou.", by);
  }
}

/** Emiterea automată, după regulile din .env. Nu aruncă niciodată erori. */
export async function autoInvoice(orderId: number, event: "paid" | "placed" | "completed") {
  try {
    const cfg = getInvoicingConfig();
    if (!cfg.configured) return;
    const order = await db.query.orders.findFirst({
      where: eq(schema.orders.id, orderId),
      columns: { paymentMethod: true, source: true },
    });
    if (!order || order.source !== "site") return;
    const due =
      order.paymentMethod === "cod"
        ? cfg.autoCod === event
        : cfg.autoCard === "paid" && event === "paid";
    if (due) await issueInvoice(orderId);
  } catch (e) {
    console.error("[facturare] emitere automată eșuată:", e);
  }
}

/** Reîncearcă facturile refuzate (ex. SmartBill indisponibil temporar). Pentru cron. */
export async function retryFailedInvoices() {
  const rows = await db
    .select({ orderId: invoices.orderId })
    .from(invoices)
    .where(
      and(
        eq(invoices.kind, "invoice"),
        eq(invoices.status, "failed"),
        lt(invoices.attempts, MAX_AUTO_ATTEMPTS),
        lt(invoices.updatedAt, sql`now() - interval '10 minutes'`),
      ),
    )
    .limit(50);
  let issued = 0;
  for (const r of rows) if ((await issueInvoice(r.orderId)).ok) issued++;
  return { tried: rows.length, issued };
}
