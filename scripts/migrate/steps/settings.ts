/**
 * Setările magazinului: general (monedă, adresă), zone de livrare + metode, taxe,
 * metode de plată active. Se salvează ca JSON în tabela `settings` — vor fi
 * folosite ca referință când reimplementăm checkout-ul.
 */
import { schema } from "../../../src/db";
import type { Ctx, StepResult } from "../context";
import { conflictUpdateAll } from "../utils";

export async function settings({ db, wp }: Ctx): Promise<StepResult> {
  const save = (key: string, value: unknown) =>
    db
      .insert(schema.settings)
      .values({ key, value: value as object })
      .onConflictDoUpdate({ target: schema.settings.key, set: conflictUpdateAll(schema.settings) });

  const general = (await wp.wc<{ id: string; value: unknown }[]>("/settings/general")).data;
  await save("wc.general", Object.fromEntries(general.map((s) => [s.id, s.value])));

  const zones = (await wp.wc<{ id: number; name: string; order: number }[]>("/shipping/zones"))
    .data;
  const fullZones = [];
  for (const z of zones) {
    const [locations, methods] = await Promise.all([
      wp.wc<unknown[]>(`/shipping/zones/${z.id}/locations`).then((r) => r.data),
      wp.wc<unknown[]>(`/shipping/zones/${z.id}/methods`).then((r) => r.data),
    ]);
    fullZones.push({ ...z, locations, methods: stripSecrets(methods) });
  }
  await save("wc.shipping_zones", fullZones);

  const taxes = await wp.all<unknown>("wc", "/taxes");
  await save("wc.tax_rates", taxes);

  const gateways = (
    await wp.wc<{ id: string; title: string; description: string; enabled: boolean }[]>(
      "/payment_gateways",
    )
  ).data;
  // Doar metadate: setările gateway-urilor pot conține chei API / parole.
  await save(
    "wc.payment_gateways",
    gateways
      .filter((g) => g.enabled)
      .map(({ id, title, description }) => ({ id, title, description })),
  );

  return {
    zones: zones.length,
    taxRates: taxes.length,
    gateways: gateways.filter((g) => g.enabled).length,
  };
}

/** Elimină recursiv câmpurile care par secrete (key, secret, password, token). */
function stripSecrets(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripSecrets);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !/(api[_-]?key|secret|password|token|passwd)/i.test(k))
        .map(([k, val]) => [k, stripSecrets(val)]),
    );
  }
  return v;
}
