import Link from "next/link";
import { connection } from "next/server";
import { countLabel, mediaUrl } from "@/lib/format";
import { getCategoryTiles, getStoreFacts } from "@/lib/queries";
import { categoryPath } from "@/lib/urls";

/** Metodele de plată active, din setările migrate din WooCommerce (ex. „Card online sau ramburs”). */
function paymentSummary(gateways: { id: string; title: string }[]) {
  if (!gateways.length) return null;
  const names = gateways.map((g) => g.title.trim()).filter(Boolean);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} sau ${names[names.length - 1]}`
    : names[0];
}

/** Bara subțire de sus: doar informații adevărate și verificabile. */
export async function AnnouncementBar() {
  await connection();
  const facts = await getStoreFacts().catch(() => null);
  const pay = facts ? paymentSummary(facts.gateways) : null;
  const items = [
    pay ? `Plată: ${pay}` : null,
    "Factură pentru fiecare comandă",
    "Retur în 14 zile, în condițiile legii",
  ].filter(Boolean) as string[];
  return (
    <div className="bg-ink text-porcelain/85 text-xs sm:text-[0.8rem]">
      <ul className="no-scrollbar mx-auto flex h-9 max-w-[96rem] items-center justify-center gap-8 overflow-x-auto px-4 whitespace-nowrap">
        {items.map((t, i) => (
          <li key={t} className={`flex items-center gap-2 ${i > 0 ? "max-sm:hidden" : ""}`}>
            <span aria-hidden className="bg-glow size-1.5 rounded-full" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Banda de încredere de pe prima pagină. */
export async function TrustStrip() {
  await connection();
  const facts = await getStoreFacts().catch(() => null);
  const pay = facts ? paymentSummary(facts.gateways) : null;
  const cells = [
    facts?.brandCount
      ? {
          title: countLabel(facts.brandCount, "brand", "branduri"),
          text: "Alimente, suplimente și cosmetice naturale, într-un singur coș.",
        }
      : null,
    pay ? { title: "Plată sigură", text: pay } : null,
    { title: "Factură fiscală", text: "Pentru fiecare comandă, pe datele tale sau ale firmei." },
    {
      title: "Retur în 14 zile",
      text: "Te poți răzgândi în 14 zile de la livrare, în condițiile legii.",
    },
  ].filter(Boolean) as { title: string; text: string }[];

  return (
    <ul className="bg-porcelain divide-lichen/70 grid divide-y rounded-[1.75rem] shadow-[inset_0_0_0_1px_var(--color-lichen)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
      {cells.map((c) => (
        <li key={c.title} className="flex flex-col gap-1 px-6 py-5">
          <span className="font-semibold">{c.title}</span>
          <span className="text-moss text-xs sm:text-sm">{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** „Cumpără pe categorii”: carduri cu imagini reale de produs. */
export async function CategoryTiles() {
  await connection();
  const tiles = await getCategoryTiles(8);
  if (!tiles.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.id}>
          <Link
            href={categoryPath(t.slug)}
            className="group bg-porcelain flex h-full flex-col gap-4 rounded-[1.75rem] p-4 shadow-[inset_0_0_0_1px_var(--color-lichen)] transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
          >
            <span className="relative flex h-28 items-end justify-center sm:h-32">
              {t.images.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src}
                  src={mediaUrl(src) ?? ""}
                  alt=""
                  loading="lazy"
                  className={`absolute bottom-0 h-[85%] w-1/2 object-contain mix-blend-multiply transition-transform duration-500 ease-[var(--ease-lab)] ${
                    [
                      "z-10 group-hover:-translate-y-1",
                      "-translate-x-[55%] scale-90 opacity-90 group-hover:-translate-x-[62%]",
                      "translate-x-[55%] scale-90 opacity-90 group-hover:translate-x-[62%]",
                    ][i]
                  }`}
                />
              ))}
            </span>
            <span className="flex items-end justify-between gap-2">
              <span className="leading-snug font-medium">{t.name}</span>
              <span className="tabular text-moss text-xs">{t.count}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
