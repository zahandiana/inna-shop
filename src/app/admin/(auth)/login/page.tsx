import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "Autentificare admin", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="bg-porcelain flex w-full max-w-sm flex-col gap-6 rounded-[var(--radius-tile)] p-8 shadow-[inset_0_0_0_1px_var(--color-lichen)]">
        <div className="flex flex-col gap-1">
          <p className="text-2xl font-semibold tracking-[-0.06em]">
            inna<span className="text-moss font-light">shop</span>
          </p>
          <h1 className="text-moss text-sm">Administrare magazin</h1>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
