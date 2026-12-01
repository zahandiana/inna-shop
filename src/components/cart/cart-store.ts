"use client";

/**
 * Coșul de cumpărături, păstrat în browser (localStorage).
 * Prețurile de aici sunt doar pentru afișare — la checkout se recalculează pe server.
 */
import { useSyncExternalStore } from "react";

export type CartItem = {
  productId: number;
  slug: string;
  name: string;
  price: string | null;
  image: string | null;
  url: string;
  qty: number;
};

const KEY = "inna-cart-v1";
const EVENT = "inna-cart";
const EMPTY: CartItem[] = [];

let cache: CartItem[] | null = null;

function read(): CartItem[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as CartItem[]) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(items: CartItem[]) {
  cache = items;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* modul privat / stocare plină — coșul rămâne în memorie */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + (Number(i.price) || 0) * i.qty, 0);
  return { items, count, subtotal };
}

export const cart = {
  add(item: Omit<CartItem, "qty">, qty = 1) {
    const items = read();
    const existing = items.find((i) => i.productId === item.productId);
    write(
      existing
        ? items.map((i) =>
            i.productId === item.productId ? { ...i, qty: Math.min(99, i.qty + qty) } : i,
          )
        : [...items, { ...item, qty }],
    );
    window.dispatchEvent(new CustomEvent("inna-cart-open"));
  },
  setQty(productId: number, qty: number) {
    write(
      qty <= 0
        ? read().filter((i) => i.productId !== productId)
        : read().map((i) => (i.productId === productId ? { ...i, qty: Math.min(99, qty) } : i)),
    );
  },
  remove(productId: number) {
    write(read().filter((i) => i.productId !== productId));
  },
};
