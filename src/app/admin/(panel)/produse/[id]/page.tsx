import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductForm } from "@/components/admin/product-form";
import { getAdminProduct, getFormOptions } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";
import { formatPrice } from "@/lib/format";
import { productPath } from "@/lib/urls";
import { saveProduct } from "../actions";

export const metadata: Metadata = { title: "Editează produs" };

type Props = PageProps<"/admin/produse/[id]">;

export default function EditProductPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <EditProduct params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const dateFmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeStyle: "short" });

async function EditProduct({ params, searchParams }: Props) {
  await requireAdmin(["owner", "editor"]);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const productId = Number(id);
  if (!Number.isInteger(productId)) notFound();
  const [p, options] = await Promise.all([getAdminProduct(productId), getFormOptions()]);
  if (!p) notFound();

  const catSlug = options.categories.find((c) => c.id === p.primaryCategoryId)?.slug;
  const publicUrl = p.status === "publish" ? productPath(p.slug, catSlug) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link href="/admin/produse/" className="text-moss text-sm hover:underline">
          ‹ Produse
        </Link>
        <h1 className="text-3xl font-semibold">{p.name}</h1>
        <p className="text-moss text-sm">
          {p.wpId && !p.localEditedAt
            ? "Importat din WordPress. După prima salvare aici, migrarea nu îl mai suprascrie."
            : p.localEditedAt
              ? `Ultima modificare în admin: ${dateFmt.format(p.localEditedAt)}`
              : null}
        </p>
        {sp.salvat ? (
          <p role="status" className="bg-glow-soft mt-2 w-fit rounded-xl px-4 py-2 text-sm">
            Modificările au fost salvate.
          </p>
        ) : null}
      </header>

      <ProductForm
        action={saveProduct.bind(null, p.id)}
        isNew={false}
        publicUrl={publicUrl}
        categories={options.categories}
        brands={options.brands}
        initial={{
          name: p.name,
          slug: p.slug,
          status: p.status === "publish" ? "publish" : "draft",
          sku: p.sku ?? "",
          regularPrice: (p.regularPrice ?? p.price ?? "").replace(".", ","),
          salePrice:
            p.salePrice && Number(p.salePrice) < Number(p.regularPrice)
              ? p.salePrice.replace(".", ",")
              : "",
          stockStatus: p.stockStatus,
          manageStock: p.manageStock,
          stockQuantity: p.stockQuantity !== null ? String(p.stockQuantity) : "",
          featured: p.featured,
          brandId: p.brandId ? String(p.brandId) : "",
          primaryCategoryId: p.primaryCategoryId ? String(p.primaryCategoryId) : "",
          categoryIds: p.categories.map((c) => c.categoryId),
          shortDescription: p.shortDescription ?? "",
          description: p.description ?? "",
          seoTitle: p.seo?.title ?? "",
          seoDescription: p.seo?.description ?? "",
          attributes: p.attributes.map((a) => ({ name: a.name, options: a.options.join(", ") })),
          images: p.images.map((i) => ({ url: i.sourceUrl, alt: i.alt ?? "" })),
        }}
      />

      {p.priceHistory.length ? (
        <section className="bg-porcelain max-w-xl rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
          <h2 className="mb-3 text-lg font-semibold">Istoric prețuri</h2>
          <ul className="divide-lichen/60 divide-y text-sm">
            {p.priceHistory.map((h) => (
              <li key={h.id} className="tabular flex justify-between gap-4 py-2">
                <span className="text-moss">{dateFmt.format(h.changedAt)}</span>
                <span>
                  {formatPrice(h.price)}
                  {h.regularPrice && h.regularPrice !== h.price ? (
                    <span className="text-moss ml-2 text-xs">
                      (întreg {formatPrice(h.regularPrice)})
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
