/**
 * Informații extrase din numele produsului (catalogul din WordPress nu le are ca atribute):
 * cantitatea netă → preț pe kg / litru, și etichete precum Bio, Vegan, Fără gluten.
 */

export type Quantity = { amount: number; unit: "g" | "ml"; label: string };

const UNIT_RE = /(\d+(?:[.,]\d+)?)\s?(kg|g|ml|l)\b(?!\s*\/)/gi;

/** „Citrat de magneziu pudra 250g” → 250 g. Pentru „2 x 30m” sau capsule → null. */
export function parseQuantity(name: string): Quantity | null {
  const matches = [...name.matchAll(UNIT_RE)];
  if (!matches.length) return null;
  // Ultima cantitate din nume e de regulă cea netă („60 capsule 56.2g” → 56.2 g).
  const m = matches[matches.length - 1];
  const value = Number(m[1].replace(",", "."));
  if (!Number.isFinite(value) || value <= 0) return null;
  // Pachete multiple („2 x 500ml”) sau variante („5l/10l”) — nu calculăm,
  // ca să nu afișăm un preț unitar greșit.
  if (/\d\s?x\s?\d/i.test(name) || /\d\s?(kg|g|ml|l)\s*\/\s*\d/i.test(name)) return null;
  const unit = m[2].toLowerCase();
  const amount = unit === "kg" ? value * 1000 : unit === "l" ? value * 1000 : value;
  return {
    amount,
    unit: unit === "kg" || unit === "g" ? "g" : "ml",
    label: `${m[1]} ${unit}`,
  };
}

const unitFormatter = new Intl.NumberFormat("ro-RO", {
  style: "currency",
  currency: "RON",
  maximumFractionDigits: 2,
});

const PIECES_RE =
  /(\d+)\s?(capsule|caps|cps|tablete|tbl|comprimate|cpr|plicuri|pastile|bucati|buc)\b/i;
const PIECE_LABEL: Record<string, string> = {
  capsule: "capsulă",
  caps: "capsulă",
  cps: "capsulă",
  tablete: "tabletă",
  tbl: "tabletă",
  comprimate: "comprimat",
  cpr: "comprimat",
  plicuri: "plic",
  pastile: "pastilă",
  bucati: "bucată",
  buc: "bucată",
};

/**
 * Prețul unitar, ca text: per capsulă/tabletă pentru suplimente („2,80 RON/capsulă”),
 * altfel pe kg sau litru („200,84 RON/kg”).
 */
export function unitPrice(price: string | null, name: string): string | null {
  const p = Number(price);
  if (!p) return null;
  const pieces = PIECES_RE.exec(name);
  if (pieces && Number(pieces[1]) > 1) {
    return `${unitFormatter.format(p / Number(pieces[1]))}/${PIECE_LABEL[pieces[2].toLowerCase()]}`;
  }
  const q = parseQuantity(name);
  if (!q || q.amount < 5) return null;
  const perK = (p / q.amount) * 1000;
  return `${unitFormatter.format(perK)}/${q.unit === "g" ? "kg" : "l"}`;
}

const BADGES: [RegExp, string][] = [
  [/\b(bio|ecologic[aă]?|organic)\b/i, "Ecologic"],
  [/\bvegan\b/i, "Vegan"],
  [/\bf[aă]r[aă] gluten\b/i, "Fără gluten"],
  [/\bf[aă]r[aă] zah[aă]r\b/i, "Fără zahăr"],
  [/\brefill|reumplere\b/i, "Reumplere"],
];

/** Etichete deduse din nume — maximum două, în ordinea importanței. */
export function productBadges(name: string): string[] {
  return BADGES.filter(([re]) => re.test(name))
    .map(([, label]) => label)
    .slice(0, 2);
}
