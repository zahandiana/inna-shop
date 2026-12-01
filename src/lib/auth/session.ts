import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";

export const SESSION_COOKIE = "inna_admin";
const SESSION_DAYS = 14;

export type AdminRole = "owner" | "editor" | "orders";
export type Admin = { id: number; email: string; name: string; role: AdminRole };

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Creează o sesiune nouă și setează cookie-ul (în server actions / route handlers). */
export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  const ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  await db.insert(schema.adminSessions).values({
    tokenHash: sha256(token),
    userId,
    expiresAt,
    userAgent: ua,
  });
  // Curățăm sesiunile expirate (ocazional, ieftin).
  await db.delete(schema.adminSessions).where(lt(schema.adminSessions.expiresAt, sql`now()`));

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(schema.adminSessions).where(eq(schema.adminSessions.tokenHash, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** Administratorul autentificat sau null. Trebuie apelat în spatele unui <Suspense>. */
export async function getAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({
      id: schema.adminUsers.id,
      email: schema.adminUsers.email,
      name: schema.adminUsers.name,
      role: schema.adminUsers.role,
      active: schema.adminUsers.active,
    })
    .from(schema.adminSessions)
    .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, schema.adminSessions.userId))
    .where(
      and(
        eq(schema.adminSessions.tokenHash, sha256(token)),
        // Timpul se compară în baza de date (fără `new Date()` la randare).
        gt(schema.adminSessions.expiresAt, sql`now()`),
      ),
    )
    .limit(1);
  if (!row || !row.active) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

/** Oprește randarea și trimite la login dacă nu există sesiune validă (sau rolul nu ajunge). */
export async function requireAdmin(roles?: AdminRole[]): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login/");
  if (roles && !roles.includes(admin.role) && admin.role !== "owner") {
    redirect("/admin/?eroare=permisiuni");
  }
  return admin;
}
