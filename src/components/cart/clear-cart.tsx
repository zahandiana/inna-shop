"use client";

import { useEffect } from "react";
import { cart, useCart } from "./cart-store";

/** Golește coșul după o comandă plasată cu succes. */
export function ClearCart() {
  const { items } = useCart();
  useEffect(() => {
    for (const i of items) cart.remove(i.productId);
  }, [items]);
  return null;
}
