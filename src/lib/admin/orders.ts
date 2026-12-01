import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";

const { orders } = schema;
export const ORDERS_PAGE_SIZE = 50;

export const ORDER_STATUSES = [
  { key: "pending", label: "În așteptarea plății" },
  { key: "processing", label: "În procesare" },
  { key: "on-hold", label: "În așteptare" },
  { key: "completed", label: "Finalizată" },
  { key: "cancelled", label: "Anulată" },
  { key: "refunded", label: "Rambursată" },
  { key: "failed", label: "Plată eșuată" },
] as const;
export const STATUS_TONE: Record<string, string> = {
  processing: "bg-glow-soft",
  completed: "bg-mineral text-moss",
  pending: "bg-[#fff1c2]",
  "on-hold": "bg-[#fff1c2]",
  cancelled: "bg-mineral text-moss line-through",
  refunded: "bg-mineral text-moss",
  failed: "bg-[#f8d9d2] text-alert",
};
export type OrderStatus = (typeof ORDER_STATUSES)[number]["key"];

/** Comenzi cu factura refuzată sau incertă (de rezolvat). */
const invoiceProblem = sql`exists (select 1 from invoices i where i.order_id = ${orders.id} and i.kind = 'invoice' and i.status in ('failed', 'uncertain'))`;

export async function listAdminOrders(f: {
  q?: string;
  status?: string;
  withdrawal?: boolean;
  invoiceIssues?: boolean;
  page: number;
}) {
  const conds: (SQL | undefined)[] = [];
  if (f.q?.trim()) {
    const q = `%${f.q.trim().replace(/[%_\\]/g, "")}%`;
    conds.push(
      or(
        ilike(orders.number, q),
        ilike(orders.email, q),
        sql`concat_ws(' ', ${orders.billing}->>'lastName', ${orders.billing}->>'firstName', ${orders.billing}->>'lastName') ilike ${q}`,
        sql`(${orders.billing}->>'phone') ilike ${q}`,
      ),
    );
  }
  if (f.status) conds.push(eq(orders.status, f.status));
  if (f.withdrawal) conds.push(isNotNull(orders.withdrawalRequestedAt));
  if (f.invoiceIssues) conds.push(invoiceProblem);
  const where = and(...conds);
  const [items, [{ total }]] = await Promise.all([
    db
      .select({
        id: orders.id,
        number: orders.number,
        status: orders.status,
        total: orders.total,
        paymentMethodTitle: orders.paymentMethodTitle,
        paidAt: orders.paidAt,
        billing: orders.billing,
        email: orders.email,
        createdAt: orders.createdAt,
        source: orders.source,
        withdrawalRequestedAt: orders.withdrawalRequestedAt,
        invoice: sql<
          string | null
        >`(select case when i.status = 'issued' then i.series || ' ' || i.number else i.status end from invoices i where i.order_id = ${orders.id} and i.kind = 'invoice' order by i.id desc limit 1)`,
        itemCount: sql<number>`(select coalesce(sum(quantity), 0)::int from order_items oi where oi.order_id = ${orders.id})`,
      })
      .from(orders)
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(ORDERS_PAGE_SIZE)
      .offset((f.page - 1) * ORDERS_PAGE_SIZE),
    db.select({ total: count() }).from(orders).where(where),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)) };
}

export async function getAdminOrder(id: number) {
  return db.query.orders.findFirst({
    where: eq(orders.id, id),
    with: {
      items: { orderBy: asc(schema.orderItems.id) },
      notes: { orderBy: desc(schema.orderNotes.id) },
      customer: { columns: { id: true, email: true } },
      invoices: { orderBy: desc(schema.invoices.id) },
      shipments: { orderBy: desc(schema.shipments.id) },
    },
  });
}

export async function getOrderCounts() {
  const [r] = await db
    .select({
      toProcess: sql<number>`count(*) filter (where ${orders.status} = 'processing')::int`,
      invoiceIssues: sql<number>`count(*) filter (where ${invoiceProblem})::int`,
      withdrawals: sql<number>`count(*) filter (where ${orders.withdrawalRequestedAt} is not null and ${orders.status} not in ('cancelled','refunded'))::int`,
    })
    .from(orders);
  return r;
}
