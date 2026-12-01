/**
 * Migrare WordPress/WooCommerce → INNA SHOP (Postgres).
 *
 *   npm run migrate                       # toți pașii, în ordine
 *   npm run migrate -- audit              # doar inventarul (nu scrie în DB)
 *   npm run migrate -- products orders    # doar anumiți pași
 *   npm run migrate -- all --limit=20     # test rapid cu 20 înregistrări / pas
 *   npm run migrate -- media --download-media
 *   npm run migrate -- orders --with-notes
 *
 * Fiecare pas e idempotent: îl poți rula de câte ori vrei, actualizează în loc să dubleze.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool, schema } from "../../src/db";
import type { Ctx, Step } from "./context";
import { audit } from "./steps/audit";
import { content, mediaStep, redirectsStep } from "./steps/content";
import { coupons, customers, orders } from "./steps/orders";
import { products, reviews } from "./steps/products";
import { settings } from "./steps/settings";
import { taxonomies } from "./steps/taxonomies";
import { flushWarnings, resetWarnings, WARNINGS_FILE } from "./utils";
import { loadWpEnv, WpClient } from "./wp-client";

const STEPS: Record<string, Step> = {
  audit,
  settings,
  taxonomies,
  products,
  reviews,
  customers,
  orders,
  coupons,
  content,
  media: mediaStep,
  redirects: redirectsStep,
};
const DEFAULT_ORDER = Object.keys(STEPS).filter((s) => s !== "audit");

async function main() {
  const args = process.argv.slice(2);
  const flags = new Set(args.filter((a) => a.startsWith("--")));
  const limitArg = args.find((a) => a.startsWith("--limit="));
  const names = args.filter((a) => !a.startsWith("--"));
  const selected = names.length === 0 || names.includes("all") ? DEFAULT_ORDER : names;

  const unknown = selected.filter((s) => !STEPS[s]);
  if (unknown.length) {
    console.error(
      `Pași necunoscuți: ${unknown.join(", ")}\nDisponibili: ${Object.keys(STEPS).join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  const env = loadWpEnv();
  const wp = new WpClient(env);
  const ctx: Ctx = {
    db,
    wp,
    env,
    opts: {
      limit: limitArg ? Number(limitArg.split("=")[1]) : undefined,
      downloadMedia: flags.has("--download-media"),
      withOrderNotes: flags.has("--with-notes"),
      mediaDir: process.env.MEDIA_DIR ?? "public/uploads",
    },
  };

  const needsWc = selected.some((s) =>
    ["settings", "taxonomies", "products", "reviews", "customers", "orders", "coupons"].includes(s),
  );
  if (needsWc && !wp.hasWcAuth()) {
    console.error("Lipsesc WC_CONSUMER_KEY / WC_CONSUMER_SECRET în .env (vezi .env.example).");
    process.exitCode = 1;
    return;
  }

  console.log(`\nMigrare din ${env.WP_URL} — pași: ${selected.join(" → ")}\n`);
  let failed = false;
  resetWarnings();

  for (const name of selected) {
    console.log(`▶ ${name}`);
    const t0 = Date.now();
    const [run] =
      name === "audit"
        ? [undefined]
        : await db.insert(schema.migrationRuns).values({ step: name }).returning();
    try {
      const stats = await STEPS[name](ctx);
      flushWarnings();
      if (run)
        await db
          .update(schema.migrationRuns)
          .set({ finishedAt: new Date(), ok: true, stats })
          .where(eq(schema.migrationRuns.id, run.id));
      console.log(`✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`, stats, "\n");
    } catch (e) {
      failed = true;
      flushWarnings();
      const msg = (e as Error).stack ?? String(e);
      if (run)
        await db
          .update(schema.migrationRuns)
          .set({ finishedAt: new Date(), ok: false, error: msg })
          .where(eq(schema.migrationRuns.id, run.id));
      console.error(`✗ ${name} a eșuat:\n${msg}\n`);
      break; // pașii următori depind de cei anteriori
    }
  }

  console.log(`Avertismentele complete (dacă există) sunt în ${WARNINGS_FILE}`);
  await pool.end();
  // Fără process.exit(): pe Windows o ieșire bruscă cu conexiuni deschise
  // declanșează „Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)”.
  process.exitCode = failed ? 1 : 0;
}

main().catch(async (e) => {
  console.error((e as Error).message ?? e);
  await pool.end().catch(() => {});
  process.exitCode = 1;
});
