/** Factura comenzii, pentru client (doar cu cheia privată a comenzii). */
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getOrderByKey } from "@/lib/checkout/orders";
import { getInvoicePdf } from "@/lib/invoicing";

export async function GET(req: Request, ctx: RouteContext<"/comanda/[number]/factura">) {
  const { number } = await ctx.params;
  const key = new URL(req.url).searchParams.get("cheie") ?? "";
  const order = await getOrderByKey(decodeURIComponent(number), key);
  if (!order) return new Response("Comanda nu există", { status: 404 });
  const inv = await db.query.invoices.findFirst({
    where: and(
      eq(schema.invoices.orderId, order.id),
      eq(schema.invoices.kind, "invoice"),
      eq(schema.invoices.status, "issued"),
    ),
    orderBy: desc(schema.invoices.id),
  });
  if (!inv) return new Response("Factura nu a fost emisă încă", { status: 404 });
  try {
    const pdf = await getInvoicePdf(inv);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Factura-${inv.series}-${inv.number}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Factura nu poate fi descărcată acum. Încearcă din nou mai târziu.", {
      status: 502,
    });
  }
}
