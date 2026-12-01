"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";
import { cart, useCart } from "./cart-store";

export function CartButton() {
  const { count } = useCart();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("inna-cart-open", onOpen);
    return () => window.removeEventListener("inna-cart-open", onOpen);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="capsule bg-ink text-porcelain hover:bg-ink-soft flex h-11 items-center gap-2.5 pr-2 pl-4 text-sm font-medium transition-colors"
        aria-label={`Coș, ${count} produse`}
      >
        <span>Coș</span>
        <span
          className={`tabular capsule grid h-7 min-w-7 place-items-center px-2 text-xs font-semibold transition-colors ${
            count ? "bg-glow text-ink" : "bg-ink-soft text-porcelain/70"
          }`}
          suppressHydrationWarning
        >
          {count}
        </span>
      </button>
      <CartDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { items, subtotal } = useCart();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="bg-porcelain text-ink m-0 ml-auto h-dvh max-h-dvh w-full max-w-md p-0 backdrop:bg-[rgb(14_42_33/0.35)] backdrop:backdrop-blur-sm open:animate-[drawer-in_.45s_var(--ease-lab)]"
      aria-label="Coșul tău"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between px-6 pt-6 pb-4">
          <h2 className="text-2xl font-semibold">Coșul tău</h2>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="capsule hover:bg-mineral h-10 px-4 text-sm font-medium"
          >
            Închide
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-3 px-6">
            <p className="text-lg">Coșul e gol.</p>
            <p className="text-moss">Adaugă produse din magazin și le găsești aici.</p>
            <button
              type="button"
              onClick={onClose}
              className="capsule bg-ink text-porcelain mt-2 h-11 px-5 text-sm font-medium"
            >
              Continuă cumpărăturile
            </button>
          </div>
        ) : (
          <>
            <ul className="divide-lichen/70 flex-1 divide-y overflow-y-auto px-6">
              {items.map((i) => (
                <li key={i.productId} className="flex gap-4 py-4">
                  <Link href={i.url} onClick={onClose} className="plate size-20 shrink-0 p-2">
                    {i.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.image} alt="" className="size-full object-contain" />
                    ) : null}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Link
                      href={i.url}
                      onClick={onClose}
                      className="line-clamp-2 text-sm leading-snug hover:underline"
                    >
                      {i.name}
                    </Link>
                    <div className="mt-auto flex items-center justify-between">
                      <QtyStepper
                        value={i.qty}
                        onChange={(q) => cart.setQty(i.productId, q)}
                        label={i.name}
                      />
                      <span className="tabular text-sm font-semibold">
                        {formatPrice((Number(i.price) || 0) * i.qty)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <footer className="border-lichen border-t px-6 pt-4 pb-6">
              <div className="flex items-baseline justify-between">
                <span className="text-moss">Subtotal</span>
                <span className="tabular text-2xl font-semibold">{formatPrice(subtotal)}</span>
              </div>
              <p className="text-moss mt-1 text-sm">Costul livrării se calculează la finalizare.</p>
              <button
                type="button"
                disabled
                className="capsule bg-ink text-porcelain mt-4 h-12 w-full text-sm font-medium disabled:opacity-40"
              >
                Finalizează comanda
              </button>
              <p className="text-moss mt-2 text-center text-xs">
                Finalizarea comenzii online e în lucru.
              </p>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}

export function QtyStepper({
  value,
  onChange,
  label,
  size = "sm",
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  size?: "sm" | "lg";
}) {
  const h = size === "lg" ? "h-12" : "h-9";
  const w = size === "lg" ? "w-12" : "w-9";
  return (
    <div
      className={`capsule bg-mineral inline-flex items-center ${h}`}
      role="group"
      aria-label={`Cantitate ${label}`}
    >
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        className={`capsule ${h} ${w} hover:bg-mineral-deep text-lg`}
        aria-label="Scade cantitatea"
      >
        −
      </button>
      <span className="tabular min-w-6 text-center text-sm font-medium" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className={`capsule ${h} ${w} hover:bg-mineral-deep text-lg`}
        aria-label="Crește cantitatea"
      >
        +
      </button>
    </div>
  );
}
