import { connection } from "next/server";
import { Suspense } from "react";
import { GridSkeleton, ProductGrid } from "@/components/product-card";
import { getLatestProducts } from "@/lib/queries";

export default function HomePage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Produse noi</h1>
      <Suspense fallback={<GridSkeleton />}>
        <LatestProducts />
      </Suspense>
    </section>
  );
}

async function LatestProducts() {
  await connection();
  const products = await getLatestProducts(16);
  return <ProductGrid products={products} />;
}
