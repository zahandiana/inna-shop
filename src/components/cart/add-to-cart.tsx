"use client";

import { useState } from "react";
import { cart, type CartItem } from "./cart-store";
import { QtyStepper } from "./cart-drawer";

type Props = Omit<CartItem, "qty"> & { disabled?: boolean };

/** Butonul mare de pe pagina produsului, cu alegerea cantității. */
export function AddToCart({ disabled, ...item }: Props) {
  const [qty, setQty] = useState(1);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <QtyStepper
        value={qty}
        onChange={(v) => setQty(Math.max(1, v))}
        label={item.name}
        size="lg"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => cart.add(item, qty)}
        className="capsule bg-ink text-porcelain hover:bg-ink-soft h-12 flex-1 px-6 text-base font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      >
        {disabled ? "Stoc epuizat" : "Adaugă în coș"}
      </button>
    </div>
  );
}

/** Butonul mic „+” de pe cardul de produs. */
export function QuickAdd({ disabled, ...item }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault();
        cart.add(item, 1);
      }}
      className="capsule bg-ink text-porcelain hover:bg-glow hover:text-ink inline-flex h-10 shrink-0 items-center justify-center gap-1.5 px-3 text-sm font-medium transition-colors disabled:hidden sm:px-4"
      aria-label={`Adaugă în coș: ${item.name}`}
    >
      <span aria-hidden className="text-lg leading-none">
        +
      </span>
      <span className="hidden sm:inline">Adaugă</span>
    </button>
  );
}
