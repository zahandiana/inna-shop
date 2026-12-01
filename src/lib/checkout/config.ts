import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Livrarea: citită din zonele de livrare migrate din WooCommerce (flat_rate + free_shipping
 * pentru zona care conține România). Se poate suprascrie din .env:
 *   SHIPPING_FLAT_COST=19.99   SHIPPING_FREE_OVER=200
 */
export type ShippingOption = { id: string; title: string; cost: number };
export type ShippingConfig = { flatCost: number | null; freeOver: number | null; title: string };

type WcMethod = {
  method_id: string;
  enabled?: boolean;
  title?: string;
  settings?: Record<string, { value?: string } | undefined>;
};
type WcZone = { name: string; locations?: { code: string; type: string }[]; methods?: WcMethod[] };

const num = (v: string | undefined) => {
  if (v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export async function getShippingConfig(): Promise<ShippingConfig> {
  const envFlat = num(process.env.SHIPPING_FLAT_COST);
  const envFree = num(process.env.SHIPPING_FREE_OVER);
  let flat: number | null = null;
  let free: number | null = null;
  let title = "Livrare prin curier";

  const row = await db.query.settings.findFirst({
    where: eq(schema.settings.key, "wc.shipping_zones"),
  });
  const zones = (row?.value as WcZone[] | undefined) ?? [];
  const ro =
    zones.find((z) => z.locations?.some((l) => l.code === "RO" || l.code.startsWith("RO:"))) ??
    zones.find((z) => /rom[aâ]nia/i.test(z.name));
  for (const m of ro?.methods ?? []) {
    if (m.enabled === false) continue;
    if (m.method_id === "flat_rate" && flat === null) {
      flat = num(m.settings?.cost?.value);
      title = m.title || m.settings?.title?.value || title;
    }
    if (m.method_id === "free_shipping" && free === null) {
      free = num(m.settings?.min_amount?.value);
    }
  }
  return { flatCost: envFlat ?? flat, freeOver: envFree ?? free, title };
}

/** Costul livrării pentru un subtotal; null dacă livrarea nu e configurată. */
export function shippingFor(cfg: ShippingConfig, subtotal: number): ShippingOption | null {
  if (cfg.freeOver !== null && subtotal >= cfg.freeOver) {
    return { id: "free_shipping", title: "Livrare gratuită", cost: 0 };
  }
  if (cfg.flatCost === null) return null;
  return { id: "flat_rate", title: cfg.title, cost: cfg.flatCost };
}

/** Metodele de plată disponibile: active în WooCommerce ȘI implementate în site-ul nou. */
export type PaymentMethod = { id: "cod" | "card"; title: string; description: string };

export async function getPaymentMethods(): Promise<PaymentMethod[]> {
  const row = await db.query.settings.findFirst({
    where: eq(schema.settings.key, "wc.payment_gateways"),
  });
  const enabled = ((row?.value as { id: string; title: string }[] | undefined) ?? []).map((g) =>
    g.id.toLowerCase(),
  );
  const methods: PaymentMethod[] = [];
  const netopiaReady = Boolean(process.env.NETOPIA_API_KEY && process.env.NETOPIA_POS_SIGNATURE);
  if (netopiaReady && (enabled.length === 0 || enabled.some((id) => id.includes("netopia")))) {
    methods.push({
      id: "card",
      title: "Card online",
      description: "Plată securizată prin NETOPIA Payments.",
    });
  }
  if (enabled.length === 0 || enabled.includes("cod")) {
    methods.push({
      id: "cod",
      title: "Ramburs",
      description: "Plătești curierului, la livrare.",
    });
  }
  return methods;
}

export const COUNTIES = [
  "Alba",
  "Arad",
  "Argeș",
  "Bacău",
  "Bihor",
  "Bistrița-Năsăud",
  "Botoșani",
  "Brăila",
  "Brașov",
  "București",
  "Buzău",
  "Călărași",
  "Caraș-Severin",
  "Cluj",
  "Constanța",
  "Covasna",
  "Dâmbovița",
  "Dolj",
  "Galați",
  "Giurgiu",
  "Gorj",
  "Harghita",
  "Hunedoara",
  "Ialomița",
  "Iași",
  "Ilfov",
  "Maramureș",
  "Mehedinți",
  "Mureș",
  "Neamț",
  "Olt",
  "Prahova",
  "Sălaj",
  "Satu Mare",
  "Sibiu",
  "Suceava",
  "Teleorman",
  "Timiș",
  "Tulcea",
  "Vâlcea",
  "Vaslui",
  "Vrancea",
];
