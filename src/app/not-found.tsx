import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <h1 className="text-3xl font-semibold">Pagina nu a fost găsită</h1>
      <p className="text-neutral-500">Este posibil ca produsul sau pagina să fi fost mutată.</p>
      <Link href="/" className="rounded bg-neutral-900 px-4 py-2 text-white">
        Înapoi la magazin
      </Link>
    </div>
  );
}
