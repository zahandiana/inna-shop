import "server-only";
import type { InvoicingConfig } from "./config";
import type { InvoiceDraft } from "./draft";

/**
 * Adaptorul SmartBill Cloud (REST, https://ws.smartbill.ro/SBORO/api).
 * Autentificare Basic: e-mailul contului + tokenul API. Toate apelurile către
 * SmartBill sunt în acest fișier.
 */
export class InvoiceProviderError extends Error {
  constructor(
    message: string,
    /** true = SmartBill a refuzat explicit (sigur nu s-a emis); false = rezultat incert (timeout, 5xx) */
    readonly definite: boolean,
  ) {
    super(message);
  }
}

type SbResponse = {
  errorText?: string;
  message?: string;
  number?: string;
  series?: string;
  url?: string;
};

function headers(cfg: InvoicingConfig, accept = "application/json") {
  return {
    Authorization: "Basic " + Buffer.from(`${cfg.email}:${cfg.token}`).toString("base64"),
    Accept: accept,
    "Content-Type": "application/json",
  };
}

async function call(
  cfg: InvoicingConfig,
  method: string,
  path: string,
  body?: unknown,
): Promise<SbResponse> {
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl + path, {
      method,
      headers: headers(cfg),
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    // Timeout / rețea: nu știm sigur dacă SmartBill a emis factura.
    throw new InvoiceProviderError(`SmartBill nu a răspuns: ${(e as Error).message}`, false);
  }
  const text = await res.text();
  let json: SbResponse = {};
  try {
    json = text ? (JSON.parse(text) as SbResponse) : {};
  } catch {
    json = { errorText: text.slice(0, 300) };
  }
  if (!res.ok || json.errorText) {
    const why = json.errorText || json.message || `HTTP ${res.status}`;
    // 5xx: incert; 4xx sau errorText: SmartBill a refuzat explicit
    throw new InvoiceProviderError(`SmartBill: ${why}`, res.status < 500);
  }
  return json;
}

export function smartbillInvoiceBody(d: InvoiceDraft, cfg: InvoicingConfig) {
  const tax = (v: InvoiceDraft["lines"][number]["vat"]) =>
    v ? { taxName: v.name, taxPercentage: v.percent } : {};
  const products: Record<string, unknown>[] = d.lines.map((l) => ({
    name: l.name.slice(0, 255),
    code: l.code,
    isDiscount: false,
    measuringUnitName: l.unit,
    currency: "RON",
    quantity: l.quantity,
    price: l.price,
    isTaxIncluded: true,
    ...tax(l.vat),
    isService: l.isService,
    saveToDb: false,
  }));
  if (d.discount) {
    products.push({
      name: "Discount",
      isDiscount: true,
      numberOfItems: d.lines.length,
      measuringUnitName: "buc",
      currency: "RON",
      isTaxIncluded: true,
      ...tax(d.discount.vat),
      discountType: 1, // valoric
      discountValue: -d.discount.amount,
    });
  }
  return {
    companyVatCode: cfg.cif,
    client: {
      name: d.client.name,
      vatCode: d.client.vatCode,
      regCom: d.client.regCom,
      isTaxPayer: d.client.isTaxPayer,
      address: d.client.address,
      city: d.client.city,
      county: d.client.county,
      country: d.client.country,
      email: d.client.email,
      phone: d.client.phone,
      saveToDb: false,
    },
    issueDate: d.issueDate,
    ...(d.dueDate ? { dueDate: d.dueDate } : {}),
    seriesName: cfg.series,
    isDraft: false,
    language: "RO",
    precision: 2,
    currency: "RON",
    useStock: false,
    mentions: d.mentions,
    products,
    ...(d.payment
      ? { payment: { value: d.payment.amount, type: d.payment.type, isCash: false } }
      : {}),
  };
}

export async function smartbillIssue(d: InvoiceDraft, cfg: InvoicingConfig) {
  const body = smartbillInvoiceBody(d, cfg);
  const r = await call(cfg, "POST", "/invoice", body);
  if (!r.number) throw new InvoiceProviderError("SmartBill nu a întors numărul facturii", false);
  return { series: r.series || cfg.series, number: r.number, request: body };
}

/** Stornare: SmartBill emite o factură nouă, cu valori negative. */
export async function smartbillReverse(
  series: string,
  number: string,
  issueDate: string,
  cfg: InvoicingConfig,
) {
  const r = await call(cfg, "POST", "/invoice/reverse", {
    companyVatCode: cfg.cif,
    seriesName: series,
    number,
    issueDate,
  });
  if (!r.number) throw new InvoiceProviderError("SmartBill nu a întors numărul storno-ului", false);
  return { series: r.series || series, number: r.number };
}

export async function smartbillPdf(series: string, number: string, cfg: InvoicingConfig) {
  const q = new URLSearchParams({ cif: cfg.cif, seriesname: series, number });
  const res = await fetch(`${cfg.baseUrl}/invoice/pdf?${q}`, {
    headers: headers(cfg, "application/octet-stream"),
    signal: AbortSignal.timeout(30_000),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok || buf.subarray(0, 4).toString() !== "%PDF") {
    throw new InvoiceProviderError(
      `SmartBill: PDF indisponibil (HTTP ${res.status})`,
      res.status < 500,
    );
  }
  return buf;
}
