"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { buildUrl, filterParams, type ListingFilters, type TagKey } from "@/lib/filters";

export type FacetData = {
  brands: { name: string; slug: string; count: number }[];
  tags: { key: TagKey; label: string; count: number }[];
  inStock: number;
  sale: number;
  priceRange: { min: number; max: number };
};

export type CategoryLink = { name: string; href: string; count: number; active?: boolean };

export type FilterPanelProps = {
  base: string;
  filters: ListingFilters;
  keep: Record<string, string | undefined>;
  facets: FacetData;
  categoryTitle: string;
  categoryLinks: CategoryLink[];
  parentLink?: { label: string; href: string };
  onNavigate?: () => void;
};

const BRANDS_VISIBLE = 8;

export function FilterPanel({
  base,
  filters,
  keep,
  facets,
  categoryTitle,
  categoryLinks,
  parentLink,
  onNavigate,
}: FilterPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const go = (next: ListingFilters) => {
    startTransition(() => {
      router.push(buildUrl(base, { ...keep, ...filterParams(next) }), { scroll: false });
    });
    onNavigate?.();
  };

  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  return (
    <div
      className={`flex flex-col gap-1 transition-opacity ${pending ? "opacity-60" : ""}`}
      aria-busy={pending}
    >
      <Section title={categoryTitle}>
        {parentLink ? (
          <Link
            href={parentLink.href}
            onClick={onNavigate}
            className="text-moss hover:text-ink mb-1 flex items-center gap-1.5 px-2 py-1 text-sm"
          >
            <span aria-hidden>‹</span> {parentLink.label}
          </Link>
        ) : null}
        <ul className="flex flex-col">
          {categoryLinks.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                onClick={onNavigate}
                aria-current={c.active ? "page" : undefined}
                className="text-ink/80 hover:bg-porcelain hover:text-ink aria-[current=page]:bg-porcelain aria-[current=page]:text-ink flex items-baseline justify-between gap-3 rounded-xl px-2 py-1.5 text-sm aria-[current=page]:font-medium aria-[current=page]:shadow-[inset_3px_0_0_var(--color-glow)]"
              >
                <span>{c.name}</span>
                <span className="tabular text-moss text-xs">{c.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Disponibilitate">
        <Check
          label="Doar produse în stoc"
          count={facets.inStock}
          checked={filters.inStock}
          onChange={() => go({ ...filters, inStock: !filters.inStock })}
        />
        <Check
          label="La reducere"
          count={facets.sale}
          checked={filters.sale}
          onChange={() => go({ ...filters, sale: !filters.sale })}
        />
      </Section>

      {facets.tags.some((t) => t.count > 0 || filters.tags.includes(t.key)) ? (
        <Section title="Caracteristici">
          {facets.tags
            .filter((t) => t.count > 0 || filters.tags.includes(t.key))
            .map((t) => (
              <Check
                key={t.key}
                label={t.label}
                count={t.count}
                checked={filters.tags.includes(t.key)}
                onChange={() => go({ ...filters, tags: toggle(filters.tags, t.key) })}
              />
            ))}
        </Section>
      ) : null}

      {facets.brands.length || filters.brands.length ? (
        <BrandSection
          brands={facets.brands}
          selected={filters.brands}
          onToggle={(slug) => go({ ...filters, brands: toggle(filters.brands, slug) })}
        />
      ) : null}

      {facets.priceRange.max > 0 ? (
        <PriceSection
          key={`${filters.priceMin}-${filters.priceMax}`}
          range={facets.priceRange}
          min={filters.priceMin}
          max={filters.priceMax}
          onApply={(priceMin, priceMax) => go({ ...filters, priceMin, priceMax })}
        />
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="group border-lichen/80 border-b pb-3 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center justify-between px-2 pt-3 pb-2 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <span
          aria-hidden
          className="text-moss text-sm transition-transform duration-300 group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <div className="flex flex-col">{children}</div>
    </details>
  );
}

function Check({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  const disabled = !checked && count === 0;
  return (
    <label
      className={`hover:bg-porcelain flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-sm ${
        disabled ? "pointer-events-none opacity-40" : ""
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="border-moss/60 peer-checked:bg-ink peer-checked:border-ink peer-focus-visible:ring-glow grid size-[1.1rem] shrink-0 place-items-center rounded-[0.35rem] border bg-white text-[0.7rem] text-transparent peer-checked:text-white peer-focus-visible:ring-2"
      >
        ✓
      </span>
      <span className="flex-1">{label}</span>
      <span className="tabular text-moss text-xs">{count}</span>
    </label>
  );
}

function BrandSection({
  brands,
  selected,
  onToggle,
}: {
  brands: { name: string; slug: string; count: number }[];
  selected: string[];
  onToggle: (slug: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);

  const visible = useMemo(() => {
    const q = query.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    // Brandurile bifate rămân mereu sus, chiar dacă au 0 produse cu filtrele curente.
    const known = new Set(brands.map((b) => b.slug));
    const missing = selected
      .filter((s) => !known.has(s))
      .map((slug) => ({ name: slug, slug, count: 0 }));
    const sorted = [...missing, ...brands].sort(
      (a, b) => Number(selected.includes(b.slug)) - Number(selected.includes(a.slug)),
    );
    const filtered = q ? sorted.filter((b) => b.name.toLowerCase().includes(q)) : sorted;
    return q || all ? filtered : filtered.slice(0, Math.max(BRANDS_VISIBLE, selected.length));
  }, [brands, selected, query, all]);

  return (
    <Section title="Brand">
      {brands.length > BRANDS_VISIBLE ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Caută între ${brands.length} branduri`}
          aria-label="Caută brand"
          className="bg-porcelain placeholder:text-moss/70 mx-1 mb-2 h-9 rounded-xl px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
        />
      ) : null}
      <div className={all && !query ? "max-h-80 overflow-y-auto" : ""}>
        {visible.map((b) => (
          <Check
            key={b.slug}
            label={b.name}
            count={b.count}
            checked={selected.includes(b.slug)}
            onChange={() => onToggle(b.slug)}
          />
        ))}
        {query && !visible.length ? (
          <p className="text-moss px-2 py-1.5 text-sm">Niciun brand găsit.</p>
        ) : null}
      </div>
      {!query && brands.length > BRANDS_VISIBLE ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="text-ink mt-1 w-fit px-2 py-1 text-sm font-medium underline-offset-4 hover:underline"
        >
          {all ? "Arată mai puține" : `Arată toate (${brands.length})`}
        </button>
      ) : null}
    </Section>
  );
}

function PriceSection({
  range,
  min,
  max,
  onApply,
}: {
  range: { min: number; max: number };
  min?: number;
  max?: number;
  onApply: (min?: number, max?: number) => void;
}) {
  const [lo, setLo] = useState(min ? String(min) : "");
  const [hi, setHi] = useState(max ? String(max) : "");
  const parse = (v: string) => {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const input =
    "bg-porcelain tabular placeholder:text-moss/60 h-10 w-full min-w-0 rounded-xl px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]";

  return (
    <Section title="Preț (RON)">
      <form
        className="flex flex-col gap-2 px-1"
        onSubmit={(e) => {
          e.preventDefault();
          let a = parse(lo);
          let b = parse(hi);
          if (a && b && a > b) [a, b] = [b, a];
          onApply(a, b);
        }}
      >
        <div className="flex items-center gap-2">
          <input
            inputMode="decimal"
            value={lo}
            onChange={(e) => setLo(e.target.value)}
            placeholder={`de la ${range.min}`}
            aria-label="Preț minim"
            className={input}
          />
          <span aria-hidden className="text-moss">
            –
          </span>
          <input
            inputMode="decimal"
            value={hi}
            onChange={(e) => setHi(e.target.value)}
            placeholder={`până la ${range.max}`}
            aria-label="Preț maxim"
            className={input}
          />
        </div>
        <button
          type="submit"
          className="capsule bg-ink text-porcelain hover:bg-ink-soft h-9 text-sm font-medium"
        >
          Aplică prețul
        </button>
      </form>
    </Section>
  );
}
