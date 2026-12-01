"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { submitCheckout, type CheckoutState } from "@/app/(shop)/checkout/actions";
import { useCart } from "@/components/cart/cart-store";
import { formatPrice } from "@/lib/format";

type Method = { id: "cod" | "card"; title: string; description: string };
type Shipping = { flatCost: number | null; freeOver: number | null; title: string };

const input =
  "bg-white h-12 w-full rounded-xl px-3.5 text-[0.95rem] shadow-[inset_0_0_0_1px_var(--color-lichen)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)] aria-[invalid=true]:shadow-[inset_0_0_0_1.5px_var(--color-alert)]";

export function CheckoutForm({
  methods,
  shipping,
  counties,
  termsUrl,
}: {
  methods: Method[];
  shipping: Shipping;
  counties: string[];
  termsUrl: string | null;
}) {
  const router = useRouter();
  const { items, subtotal } = useCart();
  const [state, action, pending] = useActionState<CheckoutState, FormData>(submitCheckout, {});
  const [isCompany, setIsCompany] = useState(false);
  const [shipDiff, setShipDiff] = useState(false);
  const [payment, setPayment] = useState<Method["id"] | undefined>(methods[0]?.id);
  const err = state.errors ?? {};

  useEffect(() => {
    if (!state.redirectTo) return;
    if (/^https?:\/\//.test(state.redirectTo)) window.location.assign(state.redirectTo);
    else router.push(state.redirectTo);
  }, [state.redirectTo, router]);

  const free = shipping.freeOver !== null && subtotal >= shipping.freeOver;
  const shipCost = free ? 0 : shipping.flatCost;
  const total = subtotal + (shipCost ?? 0);

  if (!items.length && !pending && !state.redirectTo) {
    return (
      <div className="plate flex flex-col items-start gap-3 p-10">
        <p className="text-2xl font-semibold">Coșul e gol.</p>
        <Link
          href="/"
          className="capsule bg-ink text-porcelain inline-flex h-11 items-center px-5 text-sm"
        >
          Înapoi la magazin
        </Link>
      </div>
    );
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const addr = (p: string) => ({
      firstName: s(`${p}firstName`),
      lastName: s(`${p}lastName`),
      address1: s(`${p}address1`),
      city: s(`${p}city`),
      state: s(`${p}state`),
      postcode: s(`${p}postcode`),
    });
    const payload = {
      email: s("email"),
      phone: s("phone"),
      billing: addr("b_"),
      isCompany,
      company: s("company") || undefined,
      cui: s("cui") || undefined,
      regCom: s("regCom") || undefined,
      shipToDifferent: shipDiff,
      shipping: shipDiff ? addr("s_") : undefined,
      note: s("note") || undefined,
      payment,
      acceptTerms: f.get("acceptTerms") === "on",
      items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
    };
    const data = new FormData();
    data.set("payload", JSON.stringify(payload));
    startTransition(() => action(data));
  }

  // Funcție de randare (nu componentă): o componentă definită aici s-ar remonta la fiecare
  // randare și ar goli câmpurile completate.
  const address = (p: string, title: string) => (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-3 text-lg font-semibold">{title}</legend>
      <F label="Prenume" error={err[`${p === "b_" ? "billing" : "shipping"}.firstName`]}>
        <input name={`${p}firstName`} autoComplete="given-name" className={input} required />
      </F>
      <F label="Nume" error={err[`${p === "b_" ? "billing" : "shipping"}.lastName`]}>
        <input name={`${p}lastName`} autoComplete="family-name" className={input} required />
      </F>
      <F
        label="Adresa (stradă, număr, bloc, apartament)"
        wide
        error={err[`${p === "b_" ? "billing" : "shipping"}.address1`]}
      >
        <input name={`${p}address1`} autoComplete="street-address" className={input} required />
      </F>
      <F label="Localitate" error={err[`${p === "b_" ? "billing" : "shipping"}.city`]}>
        <input name={`${p}city`} autoComplete="address-level2" className={input} required />
      </F>
      <F label="Județ" error={err[`${p === "b_" ? "billing" : "shipping"}.state`]}>
        <select
          name={`${p}state`}
          autoComplete="address-level1"
          className={input}
          required
          defaultValue=""
        >
          <option value="" disabled>
            Alege județul
          </option>
          {counties.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </F>
      <F
        label="Cod poștal (opțional)"
        error={err[`${p === "b_" ? "billing" : "shipping"}.postcode`]}
      >
        <input
          name={`${p}postcode`}
          inputMode="numeric"
          autoComplete="postal-code"
          className={input}
        />
      </F>
    </fieldset>
  );

  return (
    <form
      onSubmit={submit}
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]"
      noValidate={false}
    >
      <div className="flex flex-col gap-8">
        <section className="plate flex flex-col gap-4 p-6 sm:p-8">
          <h2 className="text-lg font-semibold">Date de contact</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="E-mail" hint="Aici primești confirmarea comenzii." error={err.email}>
              <input name="email" type="email" autoComplete="email" className={input} required />
            </F>
            <F label="Telefon" hint="Pentru curier." error={err.phone}>
              <input name="phone" type="tel" autoComplete="tel" className={input} required />
            </F>
          </div>
        </section>

        <section className="plate flex flex-col gap-5 p-6 sm:p-8">
          {address("b_", "Adresa de facturare")}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isCompany}
              onChange={(e) => setIsCompany(e.target.checked)}
              className="accent-ink size-4"
            />
            Factură pe firmă (persoană juridică)
          </label>
          {isCompany ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <F label="Denumire firmă" error={err.company}>
                <input name="company" autoComplete="organization" className={input} />
              </F>
              <F label="CUI" error={err.cui}>
                <input name="cui" className={input} placeholder="RO14399840" />
              </F>
              <F label="Nr. Reg. Com. (opțional)">
                <input name="regCom" className={input} placeholder="J40/123/2020" />
              </F>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={shipDiff}
              onChange={(e) => setShipDiff(e.target.checked)}
              className="accent-ink size-4"
            />
            Livrez la altă adresă
          </label>
          {shipDiff ? address("s_", "Adresa de livrare") : null}
          <F label="Observații pentru comandă (opțional)" wide>
            <textarea name="note" rows={3} className={`${input} h-auto py-3`} />
          </F>
        </section>

        <section className="plate flex flex-col gap-3 p-6 sm:p-8">
          <h2 className="text-lg font-semibold">Plata</h2>
          {methods.length ? (
            methods.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-start gap-3 rounded-xl bg-white p-4 shadow-[inset_0_0_0_1px_var(--color-lichen)] has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
              >
                <input
                  type="radio"
                  name="payment"
                  value={m.id}
                  checked={payment === m.id}
                  onChange={() => setPayment(m.id)}
                  className="accent-ink mt-1 size-4"
                />
                <span className="flex flex-col">
                  <span className="font-medium">{m.title}</span>
                  <span className="text-moss text-sm">{m.description}</span>
                </span>
              </label>
            ))
          ) : (
            <p className="text-alert text-sm">Nicio metodă de plată nu este activă momentan.</p>
          )}
          {err.payment ? <p className="text-alert text-sm">{err.payment}</p> : null}
        </section>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="plate flex flex-col gap-4 p-6">
          <h2 className="text-lg font-semibold">Comanda ta</h2>
          <ul className="divide-lichen/70 flex flex-col divide-y">
            {items.map((i) => (
              <li key={i.productId} className="flex gap-3 py-3">
                <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white">
                  {i.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.image} alt="" className="size-12 object-contain" />
                  ) : null}
                </span>
                <span className="flex min-w-0 flex-1 flex-col text-sm">
                  <span className="line-clamp-2">{i.name}</span>
                  <span className="text-moss tabular">
                    {i.qty} × {formatPrice(i.price)}
                  </span>
                </span>
                <span className="tabular text-sm font-medium">
                  {formatPrice((Number(i.price) || 0) * i.qty)}
                </span>
              </li>
            ))}
          </ul>
          {err.items ? <p className="text-alert text-sm">{err.items}</p> : null}
          <dl className="tabular flex flex-col gap-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-moss">Subtotal</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-moss">Livrare</dt>
              <dd>{free ? "Gratuită" : shipCost !== null ? formatPrice(shipCost) : "—"}</dd>
            </div>
            {!free && shipping.freeOver !== null ? (
              <p className="text-moss text-xs">
                Livrare gratuită de la {formatPrice(shipping.freeOver)} (mai ai{" "}
                {formatPrice(shipping.freeOver - subtotal)}).
              </p>
            ) : null}
            <div className="border-lichen mt-2 flex items-baseline justify-between border-t pt-3">
              <dt className="font-semibold">Total</dt>
              <dd className="text-2xl font-semibold">{formatPrice(total)}</dd>
            </div>
          </dl>
          <p className="text-moss text-xs">
            Prețurile includ TVA. Totalul final se confirmă la plasarea comenzii.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="acceptTerms"
              required
              className="accent-ink mt-0.5 size-4"
            />
            <span>
              Am citit și sunt de acord cu{" "}
              {termsUrl ? (
                <a href={termsUrl} target="_blank" className="underline">
                  termenii și condițiile
                </a>
              ) : (
                "termenii și condițiile"
              )}
              .
            </span>
          </label>
          {err.acceptTerms ? <p className="text-alert text-sm">{err.acceptTerms}</p> : null}
          {state.message ? (
            <p role="alert" className="text-alert text-sm">
              {state.message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || !methods.length || shipCost === null || !!state.redirectTo}
            className="capsule bg-ink text-porcelain hover:bg-ink-soft h-12 text-base font-medium disabled:opacity-50"
          >
            {pending || state.redirectTo
              ? "Se trimite comanda…"
              : payment === "card"
                ? "Plătește cu cardul"
                : "Trimite comanda"}
          </button>
          {shipCost === null ? (
            <p className="text-alert text-xs">Costul livrării nu este configurat încă.</p>
          ) : null}
        </div>
      </aside>
    </form>
  );
}

function F({
  label,
  hint,
  error,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium ${wide ? "sm:col-span-2" : ""}`}>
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
