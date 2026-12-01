/** PDF-ul unei facturi, pentru admin (descărcat din SmartBill la cerere). */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAdmin } from "@/lib/auth/session";
import { getInvoicePdf } from "@/lib/invoicing";

export async function GET(_req: Request, ctx: RouteContext<"/admin/facturi/[id]/pdf">) {
  const admin = await getAdmin();
  if (!admin || !["owner", "orders"].includes(admin.role))
    return new Response("Neautorizat", { status: 401 });
  const { id } = await ctx.params;
  const inv = await db.query.invoices.findFirst({ where: eq(schema.invoices.id, Number(id) || 0) });
  if (!inv?.number) return new Response("Factura nu există", { status: 404 });
  try {
    const pdf = await getInvoicePdf(inv);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Factura-${inv.series}-${inv.number}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return new Response((e as Error).message, { status: 502 });
  }
}
