import "server-only";
import { createHash, createPublicKey, verify as verifySig, X509Certificate } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * NETOPIA Payments — API v2 (pagină de plată găzduită de NETOPIA).
 * Implementare după SDK-ul oficial (github.com/netopiapayments/go-sdk):
 *   - start:  POST {base}/payment/card/start, header Authorization: <API key>
 *   - IPN:    POST către notifyUrl, header „Verification-token” = JWT RS512 semnat de NETOPIA;
 *             iss = "NETOPIA Payments", aud = POS signature, sub = base64(sha512(corpul cererii))
 *   - statusuri: 3 = plătit, 5 = confirmat, 4 = anulat, 12 = refuzat, 8 = rambursat
 *
 * .env:
 *   NETOPIA_API_KEY, NETOPIA_POS_SIGNATURE, NETOPIA_PUBLIC_KEY (certificatul PEM; „\n” acceptat),
 *   NETOPIA_LIVE=true pentru producție (implicit sandbox), NETOPIA_BASE_URL (opțional)
 */

const STATUS = { PAID: 3, CANCELED: 4, CONFIRMED: 5, CREDIT: 8, ERROR: 11, DECLINED: 12 } as const;

function cfg() {
  const live = process.env.NETOPIA_LIVE === "true";
  return {
    apiKey: process.env.NETOPIA_API_KEY ?? "",
    posSignature: process.env.NETOPIA_POS_SIGNATURE ?? "",
    publicKeyPem: (process.env.NETOPIA_PUBLIC_KEY ?? "").replace(/\\n/g, "\n"),
    baseUrl: (
      process.env.NETOPIA_BASE_URL ??
      (live
        ? "https://secure.netopia-payments.com/api"
        : "https://secure-sandbox.netopia-payments.com")
    ).replace(/\/+$/, ""),
    siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  };
}

type NetopiaMeta = { orderID: string; ntpID?: string; status?: number; updatedAt?: string };

export async function startCardPayment(
  orderId: number,
): Promise<{ ok: true; paymentUrl: string } | { ok: false; error: string }> {
  const c = cfg();
  if (!c.apiKey || !c.posSignature)
    return { ok: false, error: "plata cu cardul nu este configurată" };

  const order = await db.query.orders.findFirst({
    where: eq(schema.orders.id, orderId),
    with: { items: true },
  });
  if (!order?.orderKey) return { ok: false, error: "comanda nu există" };

  // orderID unic per încercare: NETOPIA respinge un orderID refolosit (eroarea 56).
  const attempt = Date.now().toString(36);
  const netopiaOrderId = `${order.number}-${attempt}`;
  const b = order.billing ?? {};
  const s = order.shipping ?? b;
  const person = (a: typeof b) => ({
    email: order.email ?? "",
    phone: b.phone ?? "",
    firstName: a.firstName ?? "",
    lastName: a.lastName ?? "",
    city: a.city ?? "",
    country: 642,
    countryName: "Romania",
    state: a.state ?? "",
    postalCode: a.postcode ?? "",
    details: a.address1 ?? "",
  });
  const back = `${c.siteUrl}/comanda/${encodeURIComponent(order.number)}/?cheie=${encodeURIComponent(order.orderKey)}&nou=1`;

  const body = {
    config: {
      emailTemplate: "",
      notifyUrl: `${c.siteUrl}/api/plati/netopia/ipn/`,
      redirectUrl: back,
      language: "ro",
    },
    payment: { options: { installments: 0, bonus: 0 } },
    order: {
      ntpID: "",
      posSignature: c.posSignature,
      dateTime: new Date().toISOString(),
      description: `Comanda ${order.number} Inna Shop`,
      orderID: netopiaOrderId,
      amount: Number(order.total),
      currency: "RON",
      billing: person(b),
      shipping: person(s),
      products: order.items.map((i) => ({
        name: i.name.slice(0, 100),
        code: i.sku ?? String(i.productId ?? i.id),
        category: "produse",
        price: Number(i.total),
        vat: 0,
      })),
      installments: { selected: 0, available: [0] },
      data: { inna_order: String(order.id) },
    },
  };

  let json: {
    payment?: { paymentURL?: string; ntpID?: string; status?: number };
    error?: { code?: string; message?: string };
  };
  try {
    const res = await fetch(`${c.baseUrl}/payment/card/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: c.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    json = await res.json();
  } catch (e) {
    return { ok: false, error: `NETOPIA nu răspunde (${(e as Error).message})` };
  }
  const url = json.payment?.paymentURL;
  if (!url) {
    return { ok: false, error: json.error?.message ?? "răspuns neașteptat de la NETOPIA" };
  }

  const meta: NetopiaMeta = {
    orderID: netopiaOrderId,
    ntpID: json.payment?.ntpID,
    status: json.payment?.status,
    updatedAt: new Date().toISOString(),
  };
  await db
    .update(schema.orders)
    .set({ meta: { ...(order.meta as object | null), netopia: meta } })
    .where(eq(schema.orders.id, order.id));
  return { ok: true, paymentUrl: url };
}

/* ───────────── IPN ───────────── */

const b64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

export class IpnError extends Error {}

/** Verifică semnătura JWT din header și integritatea corpului. Întoarce corpul parsat. */
export function verifyIpn(token: string | null, rawBody: string) {
  const c = cfg();
  if (!c.publicKeyPem || !c.posSignature) throw new IpnError("NETOPIA neconfigurat");
  if (!token) throw new IpnError("lipsește Verification-token");
  const parts = token.split(".");
  if (parts.length !== 3) throw new IpnError("token invalid");

  const header = JSON.parse(b64url(parts[0]).toString("utf8")) as { alg?: string };
  const algs: Record<string, string> = { RS256: "sha256", RS384: "sha384", RS512: "sha512" };
  const digest = header.alg ? algs[header.alg] : undefined;
  if (!digest) throw new IpnError("algoritm de semnătură neacceptat");

  const key = c.publicKeyPem.includes("CERTIFICATE")
    ? new X509Certificate(c.publicKeyPem).publicKey
    : createPublicKey(c.publicKeyPem);
  const ok = verifySig(digest, Buffer.from(`${parts[0]}.${parts[1]}`), key, b64url(parts[2]));
  if (!ok) throw new IpnError("semnătură invalidă");

  const claims = JSON.parse(b64url(parts[1]).toString("utf8")) as {
    iss?: string;
    aud?: string | string[];
    sub?: string;
    exp?: number;
    nbf?: number;
  };
  const now = Math.floor(Date.now() / 1000);
  if (claims.exp !== undefined && now > claims.exp) throw new IpnError("token expirat");
  if (claims.nbf !== undefined && now < claims.nbf) throw new IpnError("token încă nevalid");
  if (claims.iss !== "NETOPIA Payments") throw new IpnError("emitent invalid");
  const aud = Array.isArray(claims.aud) ? claims.aud[0] : claims.aud;
  if (aud !== c.posSignature) throw new IpnError("POS signature diferit");
  const hash = createHash("sha512").update(rawBody, "utf8").digest("base64");
  if (claims.sub !== hash) throw new IpnError("corpul cererii a fost modificat");

  return JSON.parse(rawBody) as {
    order?: { orderID?: string };
    payment?: { status?: number; ntpID?: string; amount?: number; message?: string };
  };
}

/** Aplică statusul primit în IPN pe comandă. Întoarce comanda (pentru e-mail) dacă tocmai s-a plătit. */
export async function applyIpn(body: ReturnType<typeof verifyIpn>) {
  const netopiaOrderId = body.order?.orderID;
  const status = body.payment?.status;
  if (!netopiaOrderId || status === undefined) throw new IpnError("IPN fără orderID/status");

  const number = netopiaOrderId.replace(/-[a-z0-9]+$/i, "");
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.number, number) });
  if (!order) throw new IpnError("comandă necunoscută");
  const meta = (order.meta ?? {}) as { netopia?: NetopiaMeta };
  if (meta.netopia?.orderID && meta.netopia.orderID !== netopiaOrderId) {
    // IPN pentru o încercare de plată mai veche: îl confirmăm, dar nu schimbăm nimic.
    return { justPaid: false, orderId: order.id };
  }

  const paid = status === STATUS.PAID || status === STATUS.CONFIRMED;
  if (
    paid &&
    body.payment?.amount !== undefined &&
    Math.abs(body.payment.amount - Number(order.total)) > 0.01
  ) {
    throw new IpnError("suma plătită diferă de totalul comenzii");
  }
  const wasPaid = Boolean(order.paidAt);
  const next = paid
    ? "processing"
    : status === STATUS.CREDIT
      ? "refunded"
      : status === STATUS.CANCELED || status === STATUS.DECLINED || status === STATUS.ERROR
        ? "failed"
        : order.status;

  await db.transaction(async (tx) => {
    await tx
      .update(schema.orders)
      .set({
        status: next,
        paidAt: paid && !wasPaid ? new Date() : order.paidAt,
        transactionId: body.payment?.ntpID ?? order.transactionId,
        meta: {
          ...meta,
          netopia: {
            ...meta.netopia,
            orderID: netopiaOrderId,
            ntpID: body.payment?.ntpID,
            status,
            updatedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date(),
      })
      .where(eq(schema.orders.id, order.id));
    await tx.insert(schema.orderNotes).values({
      orderId: order.id,
      author: "NETOPIA",
      note: `IPN: status ${status}${body.payment?.message ? ` (${body.payment.message})` : ""} → ${next}.`,
    });
  });
  return { justPaid: paid && !wasPaid, orderId: order.id };
}
