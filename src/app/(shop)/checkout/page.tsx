import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { COUNTIES, getPaymentMethods, getShippingConfig } from "@/lib/checkout/config";
import { db, schema } from "@/db";
import { ilike } from "drizzle-orm";
import { contentPath } from "@/lib/urls";

export const metadata: Metadata = { title: "Finalizează comanda", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="flex flex-col gap-8 pt-4 pb-10">
      <h1 className="text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.02] font-semibold">
        Finalizează comanda
      </h1>
      <Suspense fallback={<div className="bg-mineral-deep h-96 animate-pulse rounded-3xl" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  await connection();
  const [methods, shipping, terms] = await Promise.all([
    getPaymentMethods(),
    getShippingConfig(),
    db.query.contents.findFirst({
      where: ilike(schema.contents.path, "%termeni%"),
      columns: { path: true },
    }),
  ]);
  return (
    <CheckoutForm
      methods={methods}
      shipping={shipping}
      counties={COUNTIES}
      termsUrl={terms ? contentPath(terms.path) : null}
    />
  );
}
