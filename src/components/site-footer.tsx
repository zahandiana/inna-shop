import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getFooterPages, getStoreFacts } from "@/lib/queries";
import { contentPath, worldPath } from "@/lib/urls";
import { WORLDS } from "@/lib/worlds";
import { Wordmark } from "./site-header";

/**
 * Datele firmei (obligatorii pe site conform Legii 365/2002) — se completează în .env:
 * NEXT_PUBLIC_COMPANY_NAME, NEXT_PUBLIC_COMPANY_CUI, NEXT_PUBLIC_COMPANY_REG,
 * NEXT_PUBLIC_COMPANY_ADDRESS, NEXT_PUBLIC_COMPANY_EMAIL, NEXT_PUBLIC_COMPANY_PHONE
 */
const company = {
  name: process.env.NEXT_PUBLIC_COMPANY_NAME,
  cui: process.env.NEXT_PUBLIC_COMPANY_CUI,
  reg: process.env.NEXT_PUBLIC_COMPANY_REG,
  address: process.env.NEXT_PUBLIC_COMPANY_ADDRESS,
  email: process.env.NEXT_PUBLIC_COMPANY_EMAIL,
  phone: process.env.NEXT_PUBLIC_COMPANY_PHONE,
};

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-glow text-sm font-medium">{title}</h2>
      {children}
    </div>
  );
}

const linkCls = "text-porcelain/70 hover:text-porcelain text-sm transition-colors";

export function SiteFooter() {
  return (
    <footer className="bg-ink text-porcelain mt-24 rounded-t-[var(--radius-tile)] px-6 pt-16 pb-10 sm:px-10">
      <div className="mx-auto grid max-w-[96rem] gap-12 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-4">
          <Wordmark className="[&>span]:text-glow-soft/60 text-5xl" />
          <p className="text-porcelain/65 max-w-xs text-sm">
            Marketplace de produse naturale pentru cămară, sănătate, îngrijire și casă.
          </p>
          {company.email || company.phone ? (
            <ul className="flex flex-col gap-1 text-sm">
              {company.phone ? (
                <li>
                  <a href={`tel:${company.phone.replace(/\s/g, "")}`} className={linkCls}>
                    {company.phone}
                  </a>
                </li>
              ) : null}
              {company.email ? (
                <li>
                  <a href={`mailto:${company.email}`} className={linkCls}>
                    {company.email}
                  </a>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>

        <FooterColumn title="Cumpără">
          <ul className="flex flex-col gap-2">
            {WORLDS.map((w) => (
              <li key={w.key}>
                <Link href={worldPath(w.key)} className={linkCls}>
                  {w.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/cautare/" className={linkCls}>
                Caută în magazin
              </Link>
            </li>
          </ul>
        </FooterColumn>

        <FooterColumn title="Informații">
          <Suspense fallback={null}>
            <FooterPages />
          </Suspense>
        </FooterColumn>

        <FooterColumn title="Plată și retur">
          <Suspense fallback={null}>
            <PaymentMethods />
          </Suspense>
        </FooterColumn>
      </div>

      <div className="border-porcelain/15 mx-auto mt-14 flex max-w-[96rem] flex-col gap-6 border-t pt-8 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-porcelain/55 text-xs leading-relaxed">
          {company.name ?? "Inna Shop"}
          {company.cui ? <> &nbsp;|&nbsp; CUI {company.cui}</> : null}
          {company.reg ? <> &nbsp;|&nbsp; {company.reg}</> : null}
          {company.address ? (
            <>
              <br />
              {company.address}
            </>
          ) : null}
        </p>
        {/* Înlocuiește cu pictograma oficială ANPC (250×50 px) descărcată de pe anpc.ro. */}
        <a
          href="https://reclamatiisal.anpc.ro/"
          target="_blank"
          rel="noopener noreferrer"
          className="border-porcelain/25 hover:border-porcelain/60 flex h-[50px] w-[250px] shrink-0 items-center gap-3 rounded-lg border px-3 transition-colors"
          aria-label="ANPC – Soluționarea alternativă a litigiilor (SAL)"
        >
          <span className="text-glow text-lg leading-none font-bold">SAL</span>
          <span className="text-porcelain/75 text-[0.7rem] leading-tight">
            Soluționarea alternativă a litigiilor, ANPC
          </span>
        </a>
      </div>
    </footer>
  );
}

async function FooterPages() {
  await connection();
  const pages = await getFooterPages().catch(() => []);
  return (
    <ul className="flex flex-col gap-2">
      {pages.map((p) => (
        <li key={p.path}>
          <Link href={contentPath(p.path)} className={linkCls}>
            {p.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function PaymentMethods() {
  await connection();
  const facts = await getStoreFacts().catch(() => null);
  return (
    <ul className="flex flex-col gap-2">
      {facts?.gateways.map((g) => (
        <li key={g.id} className="text-porcelain/70 text-sm">
          {g.title}
        </li>
      ))}
      <li className="text-porcelain/70 text-sm">Retur în 14 zile, în condițiile legii</li>
    </ul>
  );
}
