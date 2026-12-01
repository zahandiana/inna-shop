/**
 * Pas 0 — inventar: ce există în WordPress, câte înregistrări, ce plugin-uri.
 * Nu scrie nimic în baza de date; salvează `migration-report.json`.
 */
import { writeFile } from "node:fs/promises";
import type { Ctx, StepResult } from "../context";
import { parseJson } from "../wp-client";

export async function audit({ wp }: Ctx): Promise<StepResult> {
  const report: Record<string, unknown> = { site: wp.baseUrl, at: new Date().toISOString() };
  const counts: StepResult = {};

  const indexUrl = wp.baseUrl + "/wp-json/";
  const index = (await parseJson(await fetch(indexUrl), indexUrl)) as {
    name: string;
    namespaces: string[];
  };
  report.name = index.name;
  report.namespaces = index.namespaces;

  const tryCount = async (label: string, api: "wc" | "wp", path: string, params = {}) => {
    try {
      counts[label] = await wp.count(api, path, params);
    } catch (e) {
      counts[label] = -1;
      console.warn(`  ✗ ${label}: ${(e as Error).message.split("\n")[0]}`);
    }
  };

  if (wp.hasWcAuth()) {
    await tryCount("products", "wc", "/products", { status: "any" });
    await tryCount("categories", "wc", "/products/categories");
    await tryCount("tags", "wc", "/products/tags");
    await tryCount("brands", "wc", "/products/brands");
    await tryCount("reviews", "wc", "/products/reviews");
    await tryCount("customers", "wc", "/customers", { role: "all" });
    await tryCount("orders", "wc", "/orders", { status: "any" });
    await tryCount("coupons", "wc", "/coupons");
    try {
      report.paymentGateways = (
        await wp.wc<{ id: string; title: string; enabled: boolean }[]>("/payment_gateways")
      ).data
        .filter((g) => g.enabled)
        .map((g) => `${g.id} (${g.title})`);
      const sys = (
        await wp.wc<{
          active_plugins?: { plugin: string; name: string; version: string }[];
          environment?: Record<string, unknown>;
          settings?: Record<string, unknown>;
        }>("/system_status")
      ).data;
      report.activePlugins = sys.active_plugins?.map((p) => `${p.name} ${p.version}`);
      report.wcVersion = sys.environment?.version;
      report.currency = sys.settings?.currency;
    } catch (e) {
      console.warn(`  ✗ system_status: ${(e as Error).message.split("\n")[0]}`);
    }
  } else {
    console.warn("  ⚠ Lipsesc WC_CONSUMER_KEY / WC_CONSUMER_SECRET — sar peste WooCommerce.");
  }

  await tryCount("pages", "wp", "/pages");
  await tryCount("posts", "wp", "/posts");
  await tryCount("media", "wp", "/media");

  report.counts = counts;
  await writeFile("migration-report.json", JSON.stringify(report, null, 2));
  console.log("\n  Raport salvat în migration-report.json");
  console.table(counts);
  if (report.activePlugins)
    console.log("  Plugin-uri active:\n   - " + (report.activePlugins as string[]).join("\n   - "));
  return counts;
}
