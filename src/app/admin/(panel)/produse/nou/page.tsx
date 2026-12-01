import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductForm } from "@/components/admin/product-form";
import { getFormOptions } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/auth/session";
import { saveProduct } from "../actions";

export const metadata: Metadata = { title: "Adaugă produs" };

export default function NewProductPage() {
  return (
    <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
      <NewProduct />
    </Suspense>
  );
}

async function NewProduct() {
  await requireAdmin(["owner", "editor"]);
  const options = await getFormOptions();
  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href="/admin/produse/" className="text-moss text-sm hover:underline">
          ‹ Produse
        </Link>
        <h1 className="text-4xl font-semibold">Produs nou</h1>
      </header>
      <ProductForm
        action={saveProduct.bind(null, null)}
        isNew
        categories={options.categories}
        brands={options.brands}
        initial={{
          name: "",
          slug: "",
          status: "draft",
          sku: "",
          regularPrice: "",
          salePrice: "",
          stockStatus: "instock",
          manageStock: false,
          stockQuantity: "",
          featured: false,
          brandId: "",
          primaryCategoryId: "",
          categoryIds: [],
          shortDescription: "",
          description: "",
          seoTitle: "",
          seoDescription: "",
          attributes: [],
          images: [],
        }}
      />
    </div>
  );
}
