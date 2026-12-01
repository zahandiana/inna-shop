import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buildUrl } from "@/lib/filters";
import { countLabel, formatPrice, mediaUrl } from "@/lib/format";
import { getFormOptions, listAdminProducts } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Produse" };

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default function ProductsPage({ searchParams }: PageProps<"/admin/produse">) {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = {
    q: str(sp.q),
    status: (str(sp.status) ?? "all") as "publish" | "draft" | "all",
    stock: (str(sp.stoc) ?? "all") as "instock" | "outofstock" | "all",
    category: Number(str(sp.categorie)) || undefined,
    page: Math.max(1, Number(str(sp.page)) || 1),
  };
  const [{ items, total, pages }, options] = await Promise.all([
    listAdminProducts(filters),
    getFormOptions(),
  ]);
  const keep = {
    q: filters.q,
    status: filters.status === "all" ? undefined : filters.status,
    stoc: filters.stock === "all" ? undefined : filters.stock,
    categorie: filters.category ? String(filters.category) : undefined,
  };
  const select =
    "bg-porcelain h-10 rounded-xl px-3 text-sm shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">Produse</h1>
          <p className="text-moss tabular text-sm">{countLabel(total, "produs", "produse")}</p>
        </div>
        <Link
          href="/admin/produse/nou/"
          className="capsule bg-ink text-porcelain hover:bg-ink-soft inline-flex h-11 items-center px-5 text-sm font-medium"
        >
          Adaugă produs
        </Link>
      </header>

      {/* Filtre: formular GET simplu — funcționează și fără JavaScript. */}
      <form className="flex flex-wrap items-center gap-2" action="/admin/produse/">
        <input
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Caută după nume sau cod"
          className={`${select} min-w-64 flex-1`}
        />
        <select
          name="status"
          defaultValue={keep.status ?? ""}
          className={select}
          aria-label="Status"
        >
          <option value="">Toate statusurile</option>
          <option value="publish">Publicate</option>
          <option value="draft">Ciorne</option>
        </select>
        <select name="stoc" defaultValue={keep.stoc ?? ""} className={select} aria-label="Stoc">
          <option value="">Orice stoc</option>
          <option value="instock">În stoc</option>
          <option value="outofstock">Fără stoc</option>
        </select>
        <select
          name="categorie"
          defaultValue={keep.categorie ?? ""}
          className={`${select} max-w-60`}
          aria-label="Categorie"
        >
          <option value="">Toate categoriile</option>
          {options.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="capsule bg-ink text-porcelain h-10 px-5 text-sm font-medium"
        >
          Filtrează
        </button>
        {Object.values(keep).some(Boolean) ? (
          <Link href="/admin/produse/" className="text-moss px-2 text-sm underline">
            Resetează
          </Link>
        ) : null}
      </form>

      <div className="bg-porcelain overflow-x-auto rounded-[1.5rem] shadow-[inset_0_0_0_1px_var(--color-lichen)]">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="text-moss border-lichen border-b text-xs">
            <tr>
              <th className="w-16 px-4 py-3 font-medium">
                <span className="sr-only">Imagine</span>
              </th>
              <th className="px-2 py-3 font-medium">Produs</th>
              <th className="px-2 py-3 font-medium">Categorie</th>
              <th className="px-2 py-3 text-right font-medium">Preț</th>
              <th className="px-2 py-3 font-medium">Stoc</th>
              <th className="px-2 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Sursă</th>
            </tr>
          </thead>
          <tbody className="divide-lichen/60 divide-y">
            {items.map((p) => {
              const img = mediaUrl(p.images[0]?.sourceUrl);
              const sale = p.price && p.regularPrice && Number(p.price) < Number(p.regularPrice);
              return (
                <tr key={p.id} className="hover:bg-mineral/50">
                  <td className="px-4 py-2">
                    <span className="grid size-11 place-items-center rounded-lg bg-white">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt="" className="size-10 object-contain" loading="lazy" />
                      ) : (
                        <span className="text-alert text-[0.6rem]">fără</span>
                      )}
                    </span>
                  </td>
                  <td className="max-w-md px-2 py-2">
                    <Link href={`/admin/produse/${p.id}/`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    <span className="text-moss block text-xs">
                      {[p.brand?.name, p.sku].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="text-moss px-2 py-2">{p.primaryCategory?.name ?? "—"}</td>
                  <td className="tabular px-2 py-2 text-right whitespace-nowrap">
                    {sale ? (
                      <span className="text-moss mr-1.5 text-xs line-through">
                        {formatPrice(p.regularPrice)}
                      </span>
                    ) : null}
                    {formatPrice(p.price) ?? "—"}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {p.stockStatus === "outofstock" ? (
                      <span className="text-alert">Epuizat</span>
                    ) : p.manageStock && p.stockQuantity !== null ? (
                      <span className="tabular">{p.stockQuantity} buc.</span>
                    ) : (
                      "În stoc"
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <span
                      className={`capsule px-2.5 py-1 text-xs ${
                        p.status === "publish" ? "bg-glow-soft" : "bg-mineral text-moss"
                      }`}
                    >
                      {p.status === "publish"
                        ? "Publicat"
                        : p.status === "draft"
                          ? "Ciornă"
                          : p.status}
                    </span>
                  </td>
                  <td className="text-moss px-4 py-2 text-xs">
                    {p.localEditedAt ? "Admin" : p.wpId ? "WordPress" : "Admin"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!items.length ? (
          <p className="text-moss p-8 text-center">Niciun produs pentru filtrele alese.</p>
        ) : null}
      </div>

      {pages > 1 ? (
        <nav aria-label="Paginare" className="flex items-center justify-center gap-2 text-sm">
          {filters.page > 1 ? (
            <Link
              href={buildUrl("/admin/produse/", { ...keep, page: filters.page - 1 })}
              className="capsule hover:bg-porcelain px-4 py-2"
            >
              Înapoi
            </Link>
          ) : null}
          <span className="tabular text-moss">
            Pagina {filters.page} din {pages}
          </span>
          {filters.page < pages ? (
            <Link
              href={buildUrl("/admin/produse/", { ...keep, page: filters.page + 1 })}
              className="capsule hover:bg-porcelain px-4 py-2"
            >
              Înainte
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
