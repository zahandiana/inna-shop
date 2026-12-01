import "server-only";

/**
 * Configurarea facturării, toată din .env. Fără cheile SmartBill, facturarea e
 * pur și simplu oprită: comenzile merg normal, iar în admin apare că nu e conectată.
 *
 *   SMARTBILL_EMAIL, SMARTBILL_TOKEN   — contul SmartBill (Contul meu > Integrări > API)
 *   SMARTBILL_CIF                      — CIF-ul firmei emitente (ex. RO12345678)
 *   SMARTBILL_SERIES                   — seria de facturi (ex. INNA)
 *   INVOICE_AUTO_CARD   = paid | off            (implicit paid: la confirmarea plății)
 *   INVOICE_AUTO_COD    = completed | placed | off  (implicit completed: la „Finalizată”)
 *   INVOICE_VAT_PAYER   = true | false          (firmă plătitoare de TVA; implicit true)
 *   INVOICE_VAT_RATES   = standard=Normala:21,reduced-rate=Redusa:11
 *                         clasa de taxă WooCommerce = numele cotei din SmartBill : procent
 *   INVOICE_SHIPPING_VAT= standard              (clasa folosită pentru transport)
 *   INVOICE_UNIT        = buc
 *   INVOICE_EMAIL       = true | false          (trimite factura PDF clientului; implicit true)
 *   INVOICE_DUE_DAYS    = 0                     (scadența, în zile; 0 = fără scadență)
 */
export type VatRate = { name: string; percent: number };

export type InvoicingConfig = {
  provider: "smartbill";
  configured: boolean;
  email: string;
  token: string;
  cif: string;
  series: string;
  baseUrl: string;
  autoCard: "paid" | "off";
  autoCod: "completed" | "placed" | "off";
  vatPayer: boolean;
  vatRates: Record<string, VatRate>;
  shippingVatClass: string;
  unit: string;
  emailCustomer: boolean;
  dueDays: number;
};

const DEFAULT_RATES = "standard=Normala:21,reduced-rate=Redusa:11,zero-rate=Scutit:0";

export function parseVatRates(raw: string): Record<string, VatRate> {
  const out: Record<string, VatRate> = {};
  for (const part of raw.split(",")) {
    const m = part.trim().match(/^([\w-]+)\s*=\s*(.+?)\s*:\s*(\d+(?:[.,]\d+)?)$/);
    if (m) out[m[1]] = { name: m[2], percent: Number(m[3].replace(",", ".")) };
  }
  return out;
}

export function getInvoicingConfig(): InvoicingConfig {
  const env = process.env;
  const email = env.SMARTBILL_EMAIL?.trim() ?? "";
  const token = env.SMARTBILL_TOKEN?.trim() ?? "";
  const cif = env.SMARTBILL_CIF?.trim() ?? "";
  const series = env.SMARTBILL_SERIES?.trim() ?? "";
  const vatRates = parseVatRates(env.INVOICE_VAT_RATES || DEFAULT_RATES);
  if (!vatRates.standard) vatRates.standard = { name: "Normala", percent: 21 };
  return {
    provider: "smartbill",
    configured: Boolean(email && token && cif && series),
    email,
    token,
    cif,
    series,
    baseUrl: (env.SMARTBILL_BASE_URL || "https://ws.smartbill.ro/SBORO/api").replace(/\/$/, ""),
    autoCard: env.INVOICE_AUTO_CARD === "off" ? "off" : "paid",
    autoCod:
      env.INVOICE_AUTO_COD === "off"
        ? "off"
        : env.INVOICE_AUTO_COD === "placed"
          ? "placed"
          : "completed",
    vatPayer: env.INVOICE_VAT_PAYER !== "false",
    vatRates,
    shippingVatClass: env.INVOICE_SHIPPING_VAT || "standard",
    unit: env.INVOICE_UNIT || "buc",
    emailCustomer: env.INVOICE_EMAIL !== "false",
    dueDays: Math.max(0, Number(env.INVOICE_DUE_DAYS) || 0),
  };
}
