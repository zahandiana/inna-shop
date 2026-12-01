import Link from "next/link";
import { SearchBox } from "@/components/search-box";
import { Suspense } from "react";

export default function NotFound() {
  return (
    <div className="flex max-w-3xl flex-col gap-6 py-20">
      <h1 className="text-[clamp(2.5rem,6vw,5rem)] leading-[0.95] font-semibold">
        Pagina nu mai există aici
      </h1>
      <p className="text-moss text-lg">
        Produsul sau pagina a fost mutată ori scoasă din catalog. Caută-l după nume sau brand:
      </p>
      <Suspense fallback={<div className="h-16" />}>
        <SearchBox size="xl" />
      </Suspense>
      <Link href="/" className="text-moss hover:text-ink w-fit underline underline-offset-4">
        Înapoi la prima pagină
      </Link>
    </div>
  );
}
