"use client";

import { startTransition, useActionState, useState } from "react";
import type { ProductFormState } from "@/app/admin/(panel)/produse/actions";
import { fieldCls } from "./login-form";

export type ProductFormValues = {
  name: string;
  slug: string;
  status: string;
  sku: string;
  regularPrice: string;
  salePrice: string;
  stockStatus: string;
  manageStock: boolean;
  stockQuantity: string;
  featured: boolean;
  brandId: string;
  primaryCategoryId: string;
  categoryIds: number[];
  shortDescription: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  attributes: { name: string; options: string }[];
  images: { url: string; alt: string }[];
};

type Option = { id: number; name: string; parentId?: number | null };

export function ProductForm({
  action,
  initial,
  categories,
  brands,
  isNew,
  publicUrl,
}: {
  action: (prev: ProductFormState, form: FormData) => Promise<ProductFormState>;
  initial: ProductFormValues;
  categories: Option[];
  brands: Option[];
  isNew: boolean;
  publicUrl?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [images, setImages] = useState(initial.images);
  const [attributes, setAttributes] = useState(initial.attributes);
  const [manageStock, setManageStock] = useState(initial.manageStock);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const err = state.errors ?? {};

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploadError(null);
    for (const file of Array.from(files)) {
      setUploading((n) => n + 1);
      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/admin/upload/", { method: "POST", body });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error ?? "Încărcarea a eșuat.");
        setImages((list) => [...list, { url: data.url!, alt: "" }]);
      } catch (e) {
        setUploadError(`${file.name}: ${(e as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  const move = (i: number, d: -1 | 1) =>
    setImages((list) => {
      const next = [...list];
      const j = i + d;
      if (j < 0 || j >= next.length) return list;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <form
      // Trimitere manuală: cu `action={…}` React golește formularul după trimitere,
      // iar la o eroare de validare utilizatorul ar pierde ce a completat.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <input type="hidden" name="attributes" value={JSON.stringify(attributes)} />

      <div className="flex flex-col gap-6">
        <Card title="Informații de bază">
          <Field label="Nume produs" error={err.name}>
            <input
              name="name"
              defaultValue={initial.name}
              required
              className={fieldCls}
              aria-invalid={!!err.name}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cod produs / EAN (SKU)" error={err.sku}>
              <input name="sku" defaultValue={initial.sku} className={fieldCls} />
            </Field>
            <Field
              label="Adresă (slug)"
              hint="Se generează din nume dacă rămâne gol."
              error={err.slug}
            >
              <input name="slug" defaultValue={initial.slug} className={fieldCls} />
            </Field>
          </div>
          <Field label="Descriere scurtă" hint="Apare lângă preț. HTML simplu permis.">
            <textarea
              name="shortDescription"
              defaultValue={initial.shortDescription}
              rows={3}
              className={`${fieldCls} h-auto py-2.5`}
            />
          </Field>
          <Field
            label="Descriere completă"
            hint="HTML permis: paragrafe, titluri, liste, linkuri, tabele."
          >
            <textarea
              name="description"
              defaultValue={initial.description}
              rows={12}
              className={`${fieldCls} h-auto py-2.5 font-mono text-sm`}
            />
          </Field>
        </Card>

        <Card title="Imagini" aside={`${images.length}/20`}>
          {images.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((img, i) => (
                <li key={img.url} className="flex flex-col gap-2">
                  <div className="relative aspect-square rounded-2xl bg-white p-3 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt="" className="size-full object-contain" />
                    {i === 0 ? (
                      <span className="capsule bg-ink text-porcelain absolute top-2 left-2 px-2 py-0.5 text-[0.65rem]">
                        Principală
                      </span>
                    ) : null}
                  </div>
                  <input
                    value={img.alt}
                    onChange={(e) =>
                      setImages((l) =>
                        l.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)),
                      )
                    }
                    placeholder="Text alternativ"
                    aria-label={`Text alternativ imaginea ${i + 1}`}
                    className={`${fieldCls} h-9 text-sm`}
                  />
                  <div className="flex gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      className="capsule hover:bg-mineral px-2 py-1 disabled:opacity-30"
                      aria-label="Mută mai în față"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === images.length - 1}
                      className="capsule hover:bg-mineral px-2 py-1 disabled:opacity-30"
                      aria-label="Mută mai în spate"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      onClick={() => setImages((l) => l.filter((_, j) => j !== i))}
                      className="capsule text-alert hover:bg-mineral ml-auto px-2 py-1"
                    >
                      Șterge
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <label className="border-lichen hover:border-ink flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-4 py-8 text-center">
            <span className="font-medium">
              {uploading ? `Se încarcă ${uploading}…` : "Adaugă imagini"}
            </span>
            <span className="text-moss text-xs">
              JPG, PNG, WebP — se convertesc automat în WebP, max. 1600 px
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              className="sr-only"
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {uploadError || err.images ? (
            <p className="text-alert text-sm">{uploadError ?? err.images}</p>
          ) : null}
        </Card>

        <Card
          title="Specificații"
          hint="Apar în tabelul de pe pagina produsului. Valori multiple separate prin virgulă."
        >
          <ul className="flex flex-col gap-2">
            {attributes.map((a, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] gap-2">
                <input
                  value={a.name}
                  onChange={(e) =>
                    setAttributes((l) =>
                      l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  placeholder="ex. Cantitate"
                  aria-label="Nume specificație"
                  className={fieldCls}
                />
                <input
                  value={a.options}
                  onChange={(e) =>
                    setAttributes((l) =>
                      l.map((x, j) => (j === i ? { ...x, options: e.target.value } : x)),
                    )
                  }
                  placeholder="ex. 500 g"
                  aria-label="Valoare"
                  className={fieldCls}
                />
                <button
                  type="button"
                  onClick={() => setAttributes((l) => l.filter((_, j) => j !== i))}
                  className="capsule text-alert hover:bg-mineral px-3 text-sm"
                >
                  Șterge
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setAttributes((l) => [...l, { name: "", options: "" }])}
            className="capsule hover:bg-mineral w-fit px-4 py-2 text-sm font-medium shadow-[inset_0_0_0_1px_var(--color-lichen)]"
          >
            Adaugă specificație
          </button>
        </Card>

        <Card
          title="SEO"
          hint="Opțional. Dacă rămân goale, se folosesc numele și descrierea produsului."
        >
          <Field label="Titlu în Google (max. 70)" error={err.seoTitle}>
            <input
              name="seoTitle"
              defaultValue={initial.seoTitle}
              maxLength={70}
              className={fieldCls}
            />
          </Field>
          <Field label="Descriere în Google (max. 170)" error={err.seoDescription}>
            <textarea
              name="seoDescription"
              defaultValue={initial.seoDescription}
              maxLength={170}
              rows={2}
              className={`${fieldCls} h-auto py-2.5`}
            />
          </Field>
        </Card>
      </div>

      <div className="flex flex-col gap-6 xl:sticky xl:top-6 xl:self-start">
        <Card title="Publicare">
          <Field label="Status">
            <select name="status" defaultValue={initial.status} className={fieldCls}>
              <option value="publish">Publicat (vizibil în magazin)</option>
              <option value="draft">Ciornă (ascuns)</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="featured"
              defaultChecked={initial.featured}
              className="accent-ink size-4"
            />
            Produs recomandat (apare primul)
          </label>
          {state.message ? (
            <p role="alert" className="text-alert text-sm">
              {state.message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || uploading > 0}
            className="capsule bg-ink text-porcelain hover:bg-ink-soft h-11 text-sm font-medium disabled:opacity-60"
          >
            {pending ? "Se salvează…" : isNew ? "Creează produsul" : "Salvează modificările"}
          </button>
          {publicUrl ? (
            <a href={publicUrl} target="_blank" className="text-moss text-center text-sm underline">
              Vezi în magazin ↗
            </a>
          ) : null}
        </Card>

        <Card title="Preț (RON, cu TVA)">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Preț întreg" error={err.regularPrice}>
              <input
                name="regularPrice"
                inputMode="decimal"
                defaultValue={initial.regularPrice}
                required
                className={`${fieldCls} tabular`}
                aria-invalid={!!err.regularPrice}
              />
            </Field>
            <Field label="Preț redus" error={err.salePrice}>
              <input
                name="salePrice"
                inputMode="decimal"
                defaultValue={initial.salePrice}
                placeholder="—"
                className={`${fieldCls} tabular`}
                aria-invalid={!!err.salePrice}
              />
            </Field>
          </div>
        </Card>

        <Card title="Stoc">
          <Field label="Disponibilitate">
            <select name="stockStatus" defaultValue={initial.stockStatus} className={fieldCls}>
              <option value="instock">În stoc</option>
              <option value="outofstock">Stoc epuizat</option>
              <option value="onbackorder">Disponibil la comandă</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="manageStock"
              checked={manageStock}
              onChange={(e) => setManageStock(e.target.checked)}
              className="accent-ink size-4"
            />
            Urmăresc cantitatea în stoc
          </label>
          {manageStock ? (
            <Field label="Cantitate" error={err.stockQuantity}>
              <input
                name="stockQuantity"
                inputMode="numeric"
                defaultValue={initial.stockQuantity}
                className={`${fieldCls} tabular`}
              />
            </Field>
          ) : null}
        </Card>

        <Card title="Organizare">
          <Field
            label="Categorie principală"
            hint="Determină adresa: /shop/<categorie>/<produs>/"
            error={err.primaryCategoryId}
          >
            <select
              name="primaryCategoryId"
              defaultValue={initial.primaryCategoryId}
              required
              className={fieldCls}
              aria-invalid={!!err.primaryCategoryId}
            >
              <option value="">Alege…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">Apare și în</legend>
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-xl bg-white p-2 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
              {categories.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={c.id}
                    defaultChecked={initial.categoryIds.includes(c.id)}
                    className="accent-ink size-4"
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Brand">
            <select name="brandId" defaultValue={initial.brandId} className={fieldCls}>
              <option value="">Fără brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        </Card>
      </div>
    </form>
  );
}

function Card({
  title,
  hint,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-porcelain flex flex-col gap-4 rounded-[1.5rem] p-6 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside ? <span className="tabular text-moss text-sm">{aside}</span> : null}
      </header>
      {hint ? <p className="text-moss -mt-2 text-sm">{hint}</p> : null}
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
      {error ? (
        <span className="text-alert text-xs font-normal">{error}</span>
      ) : hint ? (
        <span className="text-moss text-xs font-normal">{hint}</span>
      ) : null}
    </label>
  );
}
