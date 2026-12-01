/**
 * Client minimal pentru WordPress REST (wp/v2) și WooCommerce REST (wc/v3).
 * - paginare automată (header X-WP-TotalPages)
 * - reîncercare cu backoff la 429 / 5xx / erori de rețea
 * - autentificare: chei WooCommerce (Basic sau query string) și Application Password
 */
import { z } from "zod";

const EnvSchema = z.object({
  // Acceptă și greșeli frecvente: „https://site.ro/wp-admin”, „.../wp-json”, slash final.
  WP_URL: z
    .url()
    .transform((u) =>
      u.replace(/\/(wp-admin|wp-json|wp-login\.php)(\/.*)?$/i, "").replace(/\/+$/, ""),
    ),
  WC_CONSUMER_KEY: z.string().startsWith("ck_").optional(),
  WC_CONSUMER_SECRET: z.string().startsWith("cs_").optional(),
  WP_USERNAME: z.string().min(1).optional(),
  WP_APP_PASSWORD: z.string().min(1).optional(),
  WC_QUERY_AUTH: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type WpEnv = z.infer<typeof EnvSchema>;

export function loadWpEnv(): WpEnv {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Variabile de mediu invalide în .env:\n${issues.join("\n")}`);
  }
  if (parsed.data.WP_URL.startsWith("http://")) {
    console.warn(
      "⚠  WP_URL folosește http:// — cheile ar fi trimise necriptat. Folosește https://",
    );
  }
  return parsed.data;
}

type Api = "wc" | "wp";

export class WpClient {
  constructor(private readonly env: WpEnv) {}

  get baseUrl() {
    return this.env.WP_URL;
  }

  hasWcAuth() {
    return Boolean(this.env.WC_CONSUMER_KEY && this.env.WC_CONSUMER_SECRET);
  }

  hasWpAuth() {
    return Boolean(this.env.WP_USERNAME && this.env.WP_APP_PASSWORD);
  }

  private buildUrl(api: Api, path: string, params: Record<string, string | number> = {}) {
    const prefix = api === "wc" ? "/wp-json/wc/v3" : "/wp-json/wp/v2";
    const url = new URL(this.env.WP_URL + prefix + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    if (api === "wc" && this.env.WC_QUERY_AUTH && this.hasWcAuth()) {
      url.searchParams.set("consumer_key", this.env.WC_CONSUMER_KEY!);
      url.searchParams.set("consumer_secret", this.env.WC_CONSUMER_SECRET!);
    }
    return url;
  }

  private headers(api: Api): HeadersInit {
    const h: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": "inna-shop-migrator/1.0",
    };
    if (api === "wc" && this.hasWcAuth() && !this.env.WC_QUERY_AUTH) {
      h.Authorization = basic(this.env.WC_CONSUMER_KEY!, this.env.WC_CONSUMER_SECRET!);
    } else if (api === "wp" && this.hasWpAuth()) {
      h.Authorization = basic(this.env.WP_USERNAME!, this.env.WP_APP_PASSWORD!.replace(/\s+/g, ""));
    }
    return h;
  }

  async request<T>(
    api: Api,
    path: string,
    params: Record<string, string | number> = {},
  ): Promise<{ data: T; totalPages: number; total: number }> {
    const url = this.buildUrl(api, path, params);
    const maxAttempts = 5;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(url, { headers: this.headers(api) });
        if (res.status === 429 || res.status >= 500) {
          throw new RetryableError(`HTTP ${res.status} la ${redact(url)}`);
        }
        if (!res.ok) {
          const body = await res.text();
          throw new Error(`HTTP ${res.status} la ${redact(url)}\n${body.slice(0, 500)}`);
        }
        const data = (await parseJson(res, url)) as T;
        return {
          data,
          totalPages: Number(res.headers.get("x-wp-totalpages") ?? 1),
          total: Number(res.headers.get("x-wp-total") ?? 0),
        };
      } catch (err) {
        const retryable = err instanceof RetryableError || err instanceof TypeError;
        if (!retryable || attempt >= maxAttempts) throw err;
        const wait = 1000 * 2 ** (attempt - 1);
        console.warn(`  ↻ ${(err as Error).message} — reîncerc în ${wait / 1000}s`);
        await sleep(wait);
      }
    }
  }

  /** Iterează toate paginile unui endpoint de listă. */
  async *paginate<T>(api: Api, path: string, params: Record<string, string | number> = {}) {
    let page = 1;
    let totalPages = 1;
    do {
      const res = await this.request<T[]>(api, path, { per_page: 100, ...params, page });
      totalPages = res.totalPages;
      // Logăm doar listele mari (multe pagini), ca terminalul să rămână lizibil.
      if (page === 1 && res.totalPages > 1) console.log(`  ${path}: ${res.total} înregistrări`);
      for (const item of res.data) yield item;
      page++;
    } while (page <= totalPages);
  }

  async all<T>(api: Api, path: string, params: Record<string, string | number> = {}) {
    const out: T[] = [];
    for await (const item of this.paginate<T>(api, path, params)) out.push(item);
    return out;
  }

  /** Numărul total de înregistrări fără a le descărca. */
  async count(api: Api, path: string, params: Record<string, string | number> = {}) {
    const res = await this.request<unknown[]>(api, path, { ...params, per_page: 1 });
    return res.total;
  }

  wc<T>(path: string, params?: Record<string, string | number>) {
    return this.request<T>("wc", path, params);
  }
  wp<T>(path: string, params?: Record<string, string | number>) {
    return this.request<T>("wp", path, params);
  }
}

class RetryableError extends Error {}

function basic(user: string, pass: string) {
  return "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");
}

function redact(url: URL) {
  const u = new URL(url);
  if (u.searchParams.has("consumer_secret")) u.searchParams.set("consumer_secret", "***");
  if (u.searchParams.has("consumer_key")) u.searchParams.set("consumer_key", "***");
  return u.toString();
}

/** Parsează JSON cu un mesaj clar când serverul întoarce HTML (login, firewall, URL greșit). */
export async function parseJson(res: Response, url: URL | string): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    const hint = /<!doctype|<html/i.test(text)
      ? "Serverul a răspuns cu o pagină HTML în loc de JSON. Verifică WP_URL în .env (ex. https://innashop.ro, fără /wp-admin) și că REST API-ul nu e blocat de un plugin de securitate / firewall."
      : "Răspunsul nu este JSON valid.";
    throw new Error(
      `${hint}\nURL: ${redact(new URL(url))}\nÎnceput răspuns: ${text.slice(0, 200)}`,
    );
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
