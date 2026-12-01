/**
 * Redirect-uri 301 de la URL-urile vechi din WordPress (tabela `redirects`).
 * Lista e ținută în memorie și reîmprospătată la fiecare minut.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";

type Entry = { to: string; code: number };
let cache: { at: number; map: Map<string, Entry> } | null = null;
const TTL = 60_000;

async function getRedirects() {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  try {
    const rows = await db
      .select({
        from: schema.redirects.fromPath,
        to: schema.redirects.toPath,
        code: schema.redirects.statusCode,
      })
      .from(schema.redirects);
    cache = { at: Date.now(), map: new Map(rows.map((r) => [r.from, { to: r.to, code: r.code }])) };
  } catch {
    // Fără DB (ex. în dev înainte de migrare) — nu blocăm site-ul.
    cache = { at: Date.now(), map: cache?.map ?? new Map() };
  }
  return cache.map;
}

export async function proxy(request: NextRequest) {
  // Admin: verificare rapidă a cookie-ului (validarea reală se face pe server, în pagini).
  const p = request.nextUrl.pathname;
  if (p.startsWith("/admin") && !p.startsWith("/admin/login")) {
    if (!request.cookies.get("inna_admin")) {
      return NextResponse.redirect(new URL("/admin/login/", request.url));
    }
    return NextResponse.next();
  }

  const path = decodeURI(request.nextUrl.pathname).replace(/\/+$/, "") || "/";
  const hit = (await getRedirects()).get(path);
  if (!hit) return NextResponse.next();
  const url = new URL(hit.to, request.url);
  url.search = request.nextUrl.search;
  return NextResponse.redirect(url, hit.code);
}

export const config = {
  // Nu rulăm pe fișiere statice, imagini sau API.
  matcher: ["/((?!_next/|api/|uploads/|media/|favicon.ico|robots.txt|sitemap.xml).*)"],
};
