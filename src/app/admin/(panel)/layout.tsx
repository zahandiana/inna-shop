import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { logout } from "@/app/admin/actions";
import { getAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin Inna Shop" },
  robots: { index: false, follow: false },
};

const ROLE_LABEL = { owner: "Proprietar", editor: "Editor produse", orders: "Comenzi" } as const;

export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="bg-ink text-porcelain flex flex-col gap-8 px-4 py-6 lg:sticky lg:top-0 lg:h-dvh">
        <Link href="/admin/" className="px-3 text-2xl font-semibold tracking-[-0.06em]">
          inna<span className="text-glow-soft/60 font-light">shop</span>
          <span className="text-porcelain/50 ml-2 align-middle text-xs font-normal tracking-normal">
            admin
          </span>
        </Link>
        <Suspense fallback={<div className="h-48" />}>
          <AdminNav />
        </Suspense>
        <div className="mt-auto flex flex-col gap-3 px-3">
          <Suspense fallback={null}>
            <CurrentAdmin />
          </Suspense>
          <Link href="/" target="_blank" className="text-porcelain/60 hover:text-porcelain text-sm">
            Vezi magazinul ↗
          </Link>
        </div>
      </aside>
      <div className="min-w-0 px-4 py-8 sm:px-8 lg:px-12">{children}</div>
    </div>
  );
}

async function CurrentAdmin() {
  const admin = await getAdmin();
  if (!admin) return null;
  return (
    <div className="border-porcelain/15 flex flex-col gap-2 border-t pt-4 text-sm">
      <span className="font-medium">{admin.name}</span>
      <span className="text-porcelain/55 text-xs">{ROLE_LABEL[admin.role]}</span>
      <form action={logout}>
        <button type="submit" className="text-porcelain/70 hover:text-porcelain text-sm underline">
          Ieși din cont
        </button>
      </form>
    </div>
  );
}
