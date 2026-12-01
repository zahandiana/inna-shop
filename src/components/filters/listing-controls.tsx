"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buildUrl } from "@/lib/filters";
import { FilterPanel, type FilterPanelProps } from "./filter-panel";

const SORTS = [
  { key: "recomandate", label: "Recomandate" },
  { key: "noutati", label: "Cele mai noi" },
  { key: "pret-crescator", label: "Preț crescător" },
  { key: "pret-descrescator", label: "Preț descrescător" },
];

/** Meniul de sortare. Păstrează filtrele, resetează pagina. */
export function SortSelect({
  base,
  current,
  keep,
}: {
  base: string;
  current: string;
  keep: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-moss max-sm:sr-only">Sortează</span>
      <select
        value={current}
        onChange={(e) =>
          startTransition(() =>
            router.push(buildUrl(base, { ...keep, sort: e.target.value }), { scroll: false }),
          )
        }
        className="capsule bg-porcelain h-10 cursor-pointer appearance-none bg-[length:10px] bg-[right_1rem_center] bg-no-repeat pr-9 pl-4 font-medium shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%230e2a21' stroke-width='1.5'/%3E%3C/svg%3E\")",
        }}
      >
        {SORTS.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Butonul „Filtre” + sertarul cu panoul de filtre, pe ecrane mici. */
export function MobileFilters({
  activeCount,
  ...panel
}: FilterPanelProps & { activeCount: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="capsule bg-ink text-porcelain inline-flex h-10 items-center gap-2 px-4 text-sm font-medium lg:hidden"
        aria-haspopup="dialog"
      >
        Filtre
        {activeCount ? (
          <span className="bg-glow text-ink tabular grid size-5 place-items-center rounded-full text-xs">
            {activeCount}
          </span>
        ) : null}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
        aria-label="Filtre"
        className="bg-mineral text-ink m-0 mr-auto h-dvh max-h-dvh w-[min(22rem,90vw)] p-0 backdrop:bg-[rgb(14_42_33/0.35)] backdrop:backdrop-blur-sm open:animate-[drawer-in-left_.45s_var(--ease-lab)]"
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between px-5 pt-5 pb-2">
            <h2 className="text-2xl font-semibold">Filtre</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              autoFocus
              className="capsule hover:bg-porcelain h-10 px-4 text-sm font-medium"
            >
              Gata
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-3 pb-8">
            {/* Pe mobil panoul rămâne deschis după o bifă, ca să poți combina filtre. */}
            <FilterPanel {...panel} />
          </div>
        </div>
      </dialog>
    </>
  );
}
