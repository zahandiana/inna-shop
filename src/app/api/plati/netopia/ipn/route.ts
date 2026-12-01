/** IPN NETOPIA: confirmarea plății, trimisă de NETOPIA server-la-server. */
import { eq } from "drizzle-orm";
import { after } from "next/server";
import { db, schema } from "@/db";
import { getOrderByKey, sendOrderEmails } from "@/lib/checkout/orders";
import { autoInvoice } from "@/lib/invoicing";
import { applyIpn, IpnError, verifyIpn } from "@/lib/payments/netopia";

export async function POST(request: Request) {
  const raw = await request.text();
  try {
    const body = verifyIpn(request.headers.get("verification-token"), raw);
    const { justPaid, orderId } = await applyIpn(body);
    if (justPaid) {
      const o = await db.query.orders.findFirst({ where: eq(schema.orders.id, orderId) });
      const full = o?.orderKey ? await getOrderByKey(o.number, o.orderKey) : null;
      if (full) await sendOrderEmails(full);
      // Factura după confirmarea plății, fără să întârzie răspunsul către NETOPIA.
      after(() => autoInvoice(orderId, "paid"));
    }
    return Response.json({ errorType: 0, errorCode: 0, errorMessage: "" });
  } catch (e) {
    const msg = e instanceof IpnError ? e.message : "eroare internă";
    if (!(e instanceof IpnError)) console.error("[netopia ipn]", e);
    // 4xx → NETOPIA reîncearcă mai târziu.
    return Response.json({ errorType: 1, errorCode: 1, errorMessage: msg }, { status: 400 });
  }
}
