import Link from "next/link";
import { SORTS, type SortKey } from "@/lib/queries";

/** Construiește un URL păstrând filtrele curente. */
export function withParams(
  base: string,
  params: Record<string, string | number | undefined | null>,
) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && !(k === "page" && Number(v) === 1)) {
      if (!(k === "sort" && v === "recomandate")) sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `${base}?${qs}` : base;
}

export function SortBar({
  base,
  current,
  keep,
}: {
  base: string;
  current: SortKey;
  keep: Record<string, string | undefined>;
}) {
  return (
    <nav aria-label="Sortare" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
      {SORTS.map((s) => (
        <Link
          key={s.key}
          href={withParams(base, { ...keep, sort: s.key })}
          aria-current={s.key === current ? "true" : undefined}
          className="capsule text-ink/75 hover:text-ink aria-[current=true]:bg-ink aria-[current=true]:text-porcelain inline-flex h-10 shrink-0 items-center px-4 text-sm transition-colors"
          scroll={false}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pagination({
  base,
  page,
  pages,
  keep,
}: {
  base: string;
  page: number;
  pages: number;
  keep: Record<string, string | undefined>;
}) {
  if (pages <= 1) return null;
  // Afișăm prima, ultima și vecinii paginii curente.
  const nums = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  return (
    <nav aria-label="Paginare" className="mt-14 flex items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link
          href={withParams(base, { ...keep, page: page - 1 })}
          className="capsule hover:bg-porcelain inline-flex h-11 items-center px-5 text-sm"
        >
          Înapoi
        </Link>
      ) : null}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - nums[i - 1] > 1 ? <span className="text-moss px-1">…</span> : null}
          <Link
            href={withParams(base, { ...keep, page: n })}
            aria-current={n === page ? "page" : undefined}
            className="capsule tabular hover:bg-porcelain aria-[current=page]:bg-ink aria-[current=page]:text-porcelain grid h-11 min-w-11 place-items-center px-3 text-sm"
          >
            {n}
          </Link>
        </span>
      ))}
      {page < pages ? (
        <Link
          href={withParams(base, { ...keep, page: page + 1 })}
          className="capsule hover:bg-porcelain inline-flex h-11 items-center px-5 text-sm"
        >
          Înainte
        </Link>
      ) : null}
    </nav>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="plate flex flex-col items-start gap-3 p-10">
      <p className="text-2xl font-semibold">{title}</p>
      {children}
    </div>
  );
}
