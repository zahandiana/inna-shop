"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { uniqueProductSlug } from "@/lib/admin/products";
import { cleanHtml, slugify } from "@/lib/admin/text";
import { requireAdmin } from "@/lib/auth/session";

export type ProductFormState = {
  errors?: Partial<Record<string, string>>;
  message?: string;
};

const money = z
  .string()
  .trim()
  .transform((v) => v.replace(",", "."))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), "Preț invalid (ex. 49,90).")
  .transform((v) => (v === "" ? null : Number(v).toFixed(2)));

const ProductSchema = z
  .object({
    name: z.string().trim().min(3, "Numele are minimum 3 caractere.").max(250),
    slug: z.string().trim().max(200).optional(),
    status: z.enum(["publish", "draft"]),
    sku: z.string().trim().max(100).optional(),
    regularPrice: money.refine((v) => v !== null && Number(v) > 0, "Prețul este obligatoriu."),
    salePrice: money,
    stockStatus: z.enum(["instock", "outofstock", "onbackorder"]),
    manageStock: z.boolean(),
    stockQuantity: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Stoc invalid."),
    featured: z.boolean(),
    brandId: z.coerce.number().int().positive().optional(),
    primaryCategoryId: z.coerce.number({ error: "Alege categoria principală." }).int().positive(),
    categoryIds: z.array(z.coerce.number().int().positive()),
    shortDescription: z.string().max(5000).optional(),
    description: z.string().max(100_000).optional(),
    seoTitle: z.string().trim().max(70, "Titlul SEO are maximum 70 de caractere.").optional(),
    seoDescription: z
      .string()
      .trim()
      .max(170, "Descrierea SEO are maximum 170 de caractere.")
      .optional(),
    attributes: z
      .array(z.object({ name: z.string().trim(), options: z.string().trim() }))
      .transform((rows) =>
        rows
          .filter((r) => r.name && r.options)
          .map((r, position) => ({
            wpId: 0,
            name: r.name,
            options: r.options
              .split(",")
              .map((o) => o.trim())
              .filter(Boolean),
            visible: true,
            variation: false,
            position,
          })),
      ),
    images: z
      .array(z.object({ url: z.string().min(1), alt: z.string().trim().max(200) }))
      .max(20, "Maximum 20 de imagini."),
  })
  .refine((d) => !d.salePrice || Number(d.salePrice) < Number(d.regularPrice), {
    path: ["salePrice"],
    message: "Prețul redus trebuie să fie mai mic decât prețul întreg.",
  });

function readForm(form: FormData) {
  const json = <T>(key: string, fallback: T): T => {
    try {
      return JSON.parse(String(form.get(key) ?? "")) as T;
    } catch {
      return fallback;
    }
  };
  const opt = (k: string) => {
    const v = form.get(k);
    return v === null || v === "" ? undefined : String(v);
  };
  return {
    name: String(form.get("name") ?? ""),
    slug: opt("slug"),
    status: String(form.get("status") ?? "draft"),
    sku: opt("sku"),
    regularPrice: String(form.get("regularPrice") ?? ""),
    salePrice: String(form.get("salePrice") ?? ""),
    stockStatus: String(form.get("stockStatus") ?? "instock"),
    manageStock: form.get("manageStock") === "on",
    stockQuantity: String(form.get("stockQuantity") ?? ""),
    featured: form.get("featured") === "on",
    brandId: opt("brandId"),
    primaryCategoryId: opt("primaryCategoryId"),
    categoryIds: form.getAll("categoryIds").map(String),
    shortDescription: opt("shortDescription"),
    description: opt("description"),
    seoTitle: opt("seoTitle"),
    seoDescription: opt("seoDescription"),
    attributes: json<{ name: string; options: string }[]>("attributes", []),
    images: json<{ url: string; alt: string }[]>("images", []),
  };
}

export async function saveProduct(
  productId: number | null,
  _prev: ProductFormState,
  form: FormData,
): Promise<ProductFormState> {
  await requireAdmin(["owner", "editor"]);

  const parsed = ProductSchema.safeParse(readForm(form));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { errors, message: "Verifică câmpurile marcate." };
  }
  const d = parsed.data;

  // Imaginile pot veni doar din încărcările noastre sau din vechiul WordPress.
  const badImage = d.images.find((i) => !/^(\/media\/|https?:\/\/)/.test(i.url));
  if (badImage) return { errors: { images: "Imagine invalidă." }, message: "Imagine invalidă." };

  const slug = await uniqueProductSlug(
    slugify(d.slug || d.name) || "produs",
    productId ?? undefined,
  );
  const price = d.salePrice ?? d.regularPrice;
  const now = new Date();
  const categoryIds = [...new Set([d.primaryCategoryId, ...d.categoryIds])];

  const values = {
    name: d.name,
    slug,
    status: d.status,
    sku: d.sku || null,
    price,
    regularPrice: d.regularPrice,
    salePrice: d.salePrice,
    stockStatus: d.stockStatus,
    manageStock: d.manageStock,
    stockQuantity: d.manageStock ? d.stockQuantity : null,
    featured: d.featured,
    brandId: d.brandId ?? null,
    primaryCategoryId: d.primaryCategoryId,
    shortDescription: cleanHtml(d.shortDescription),
    description: cleanHtml(d.description),
    attributes: d.attributes,
    seo:
      d.seoTitle || d.seoDescription
        ? { title: d.seoTitle || undefined, description: d.seoDescription || undefined }
        : null,
    localEditedAt: now,
    updatedAt: now,
  };

  const id = await db.transaction(async (tx) => {
    let id = productId;
    let priceChanged = true;
    if (id) {
      const before = await tx.query.products.findFirst({
        where: eq(schema.products.id, id),
        columns: { price: true, regularPrice: true },
      });
      if (!before) throw new Error("Produsul nu mai există.");
      priceChanged = before.price !== price || before.regularPrice !== d.regularPrice;
      await tx.update(schema.products).set(values).where(eq(schema.products.id, id));
    } else {
      const [row] = await tx
        .insert(schema.products)
        .values({ ...values, type: "simple", publishedAt: now })
        .returning({ id: schema.products.id });
      id = row.id;
    }

    await tx.delete(schema.productCategories).where(eq(schema.productCategories.productId, id));
    await tx
      .insert(schema.productCategories)
      .values(categoryIds.map((categoryId) => ({ productId: id!, categoryId })))
      .onConflictDoNothing();

    await tx.delete(schema.productImages).where(eq(schema.productImages.productId, id));
    if (d.images.length) {
      await tx
        .insert(schema.productImages)
        .values(
          d.images.map((img, position) => ({
            productId: id!,
            sourceUrl: img.url,
            alt: img.alt || null,
            position,
          })),
        )
        .onConflictDoNothing();
    }

    if (priceChanged) {
      await tx
        .insert(schema.priceHistory)
        .values({ productId: id, price, regularPrice: d.regularPrice, source: "admin" });
    }
    return id;
  });

  redirect(`/admin/produse/${id}/?salvat=1`);
}
