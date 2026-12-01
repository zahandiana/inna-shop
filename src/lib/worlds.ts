/**
 * Cele 4 „lumi” ale magazinului — grupează cele 22 de categorii din WordPress.
 * O categorie nouă care nu apare aici ajunge automat în „Casă”.
 */
export type WorldKey = "camara" | "sanatate" | "ingrijire" | "casa";

export const WORLDS: {
  key: WorldKey;
  name: string;
  description: string;
  categorySlugs: string[];
}[] = [
  {
    key: "camara",
    name: "Cămară",
    description: "Alimente de bază, cereale, cafea, ceaiuri și dulciuri naturale.",
    categorySlugs: [
      "alimente-de-baza",
      "cereale",
      "paste-fainoase",
      "condimente-si-mixuri",
      "conserve-si-produse-instant",
      "dulciuri",
      "cafea",
      "ceaiuri",
      "bauturi-necarbogazoase",
    ],
  },
  {
    key: "sanatate",
    name: "Sănătate",
    description: "Suplimente alimentare, produse naturiste și nutriție sportivă.",
    categorySlugs: [
      "alte-suplimente-alimentare",
      "produse-dietetice-naturiste",
      "suplimente-nutritie-sportiva",
      "suplimente-alimentare-copii",
    ],
  },
  {
    key: "ingrijire",
    name: "Îngrijire",
    description: "Cosmetice naturale, igienă dentară, șampoane și aromaterapie.",
    categorySlugs: [
      "produse-antiimbatranire-si-frumusete",
      "sampoane-de-par",
      "igiena-dentara-copii",
      "articole-igiena-dentara-copii",
      "aparate-aromaterapie-si-wellness",
    ],
  },
  {
    key: "casa",
    name: "Casă",
    description: "Detergenți ecologici, reumplere, saci menajeri și accesorii de bucătărie.",
    categorySlugs: [
      "detergenti-universali",
      "saci-menajeri",
      "rasnite-dozatoare-condimente",
      "diverse",
    ],
  },
];

export function worldOfCategory(slug: string) {
  return WORLDS.find((w) => w.categorySlugs.includes(slug)) ?? WORLDS[3];
}

/** Căutări frecvente, după nevoie — folosite în hero. */
export const NEEDS = [
  "Magneziu",
  "Vitamina C",
  "Electroliți",
  "Detergent de vase",
  "Periuță din bambus",
  "Cafea",
  "Ceai",
  "Șampon natural",
];
