import "server-only";
import type { Address } from "@/db/schema";
import type { InvoicingConfig, VatRate } from "./config";

/** Factura, independent de programul de facturare. Prețurile sunt cu TVA inclus. */
export type InvoiceClient = {
  name: string;
  isCompany: boolean;
  vatCode: string;
  regCom: string;
  isTaxPayer: boolean;
  address: string;
  city: string;
  county: string;
  country: string;
  email: string;
  phone: string;
};
export type InvoiceLine = {
  name: string;
  code: string;
  quantity: number;
  /** preț unitar cu TVA */
  price: number;
  vat: VatRate | null;
  isService: boolean;
  unit: string;
};
export type InvoiceDraft = {
  orderNumber: string;
  issueDate: string;
  dueDate: string | null;
  client: InvoiceClient;
  lines: InvoiceLine[];
  /** reducere totală, cu TVA, aplicată la liniile de mai sus */
  discount: { amount: number; vat: VatRate | null } | null;
  /** plată deja încasată (card) */
  payment: { type: "Card"; amount: number } | null;
  mentions: string;
  total: number;
};

type OrderInput = {
  number: string;
  email: string | null;
  billing: Address | null;
  total: string;
  shippingTotal: string | null;
  shippingLines: unknown;
  discountTotal: string | null;
  paymentMethod: string | null;
  paidAt: Date | null;
  items: {
    name: string;
    sku: string | null;
    quantity: number;
    price: string | null;
    total: string | null;
    taxClass: string | null;
  }[];
};

/** Data calendaristică în România (facturile se datează după ora locală). */
export function roDate(d = new Date(), plusDays = 0) {
  const x = new Date(d.getTime() + plusDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest" }).format(x);
}

const num = (v: string | null | undefined) => Number(v ?? 0) || 0;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildDraft(
  order: OrderInput,
  cfg: InvoicingConfig,
  now = new Date(),
): InvoiceDraft {
  const vatFor = (cls: string | null | undefined): VatRate | null =>
    cfg.vatPayer ? (cfg.vatRates[cls || "standard"] ?? cfg.vatRates.standard) : null;

  const b = order.billing ?? {};
  const person = [b.firstName, b.lastName].filter(Boolean).join(" ").trim();
  const isCompany = Boolean(b.company?.trim() && b.cui?.trim());
  const cui = (b.cui ?? "").replace(/\s+/g, "").toUpperCase();
  const client: InvoiceClient = {
    name: isCompany ? b.company!.trim() : person || order.email || "Client",
    isCompany,
    vatCode: isCompany ? cui : "",
    regCom: isCompany ? (b.regCom ?? "").trim() : "",
    isTaxPayer: isCompany && cui.startsWith("RO"),
    address: [b.address1, b.address2].filter(Boolean).join(", "),
    city: b.city ?? "",
    county: b.state ?? "",
    country: "Romania",
    email: order.email ?? b.email ?? "",
    phone: b.phone ?? "",
  };

  const lines: InvoiceLine[] = order.items.map((i) => {
    const qty = i.quantity || 1;
    // prețul unitar efectiv (după eventuale reduceri pe linie)
    const price = i.total != null ? num(i.total) / qty : num(i.price);
    return {
      name: i.name,
      code: i.sku ?? "",
      quantity: qty,
      price: round2(price),
      vat: vatFor(i.taxClass),
      isService: false,
      unit: cfg.unit,
    };
  });

  const shipping = num(order.shippingTotal);
  if (shipping > 0) {
    const title =
      (Array.isArray(order.shippingLines) &&
        (order.shippingLines[0] as { method_title?: string } | undefined)?.method_title) ||
      "Transport";
    lines.push({
      name: /transport|livrare|curier/i.test(title) ? title : `Transport — ${title}`,
      code: "",
      quantity: 1,
      price: shipping,
      vat: vatFor(cfg.shippingVatClass),
      isService: true,
      unit: "serv",
    });
  }

  const discountTotal = num(order.discountTotal);
  const discount = discountTotal > 0 ? { amount: discountTotal, vat: vatFor("standard") } : null;
  const total = num(order.total);
  // Plata online e deja încasată: o trecem pe factură. Rambursul se încasează la livrare.
  const paidByCard = order.paymentMethod !== "cod" && Boolean(order.paidAt);

  return {
    orderNumber: order.number,
    issueDate: roDate(now),
    dueDate: cfg.dueDays ? roDate(now, cfg.dueDays) : null,
    client,
    lines,
    discount,
    payment: paidByCard ? { type: "Card", amount: total } : null,
    mentions: `Comanda online nr. ${order.number}`,
    total,
  };
}

/** Diferența dintre totalul facturii și totalul comenzii (rotunjiri, reduceri). */
export function draftDifference(d: InvoiceDraft) {
  const sum = d.lines.reduce((s, l) => s + l.price * l.quantity, 0) - (d.discount?.amount ?? 0);
  return round2(sum - d.total);
}
