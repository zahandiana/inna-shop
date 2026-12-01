/**
 * Normalizează DATABASE_URL pentru driver-ul `pg`.
 * Furnizorii (Neon, Supabase etc.) dau URL-uri cu `sslmode=require`, pe care `pg` îl tratează
 * oricum ca `verify-full`, dar afișează un avertisment. Îl setăm explicit — același nivel de
 * securitate, fără avertisment.
 */
export function normalizeDatabaseUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const u = new URL(url);
    const mode = u.searchParams.get("sslmode");
    if (
      (mode === "require" || mode === "prefer" || mode === "verify-ca") &&
      !u.searchParams.has("uselibpqcompat")
    ) {
      u.searchParams.set("sslmode", "verify-full");
    }
    return u.toString();
  } catch {
    return url;
  }
}
