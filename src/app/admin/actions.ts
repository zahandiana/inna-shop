"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";

export type LoginState = { error?: string; email?: string };

// Limitare simplă a încercărilor (în memoria procesului): 5 greșeli / 15 minute per e-mail+IP.
const attempts = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60 * 1000;

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(form.get("password") ?? "");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${email}|${ip}`;
  const now = Date.now();
  const a = attempts.get(key);
  if (a && a.n >= 5 && a.until > now) {
    return { error: "Prea multe încercări. Încearcă din nou peste 15 minute.", email };
  }

  const user = email
    ? await db.query.adminUsers.findFirst({ where: eq(schema.adminUsers.email, email) })
    : undefined;
  // Verificăm parola și când contul nu există, ca timpul de răspuns să nu-l dezvăluie.
  const ok = await verifyPassword(
    password,
    user?.passwordHash ?? "scrypt$32768$00$" + "00".repeat(64),
  );

  if (!user || !user.active || !ok) {
    attempts.set(key, { n: (a && a.until > now ? a.n : 0) + 1, until: now + WINDOW });
    return { error: "E-mailul sau parola nu sunt corecte.", email };
  }

  attempts.delete(key);
  await createSession(user.id);
  await db
    .update(schema.adminUsers)
    .set({ lastLoginAt: new Date() })
    .where(eq(schema.adminUsers.id, user.id));
  redirect("/admin/");
}

export async function logout() {
  await destroySession();
  redirect("/admin/login/");
}
