/**
 * Clienți, comenzi (cu produse și, opțional, notițe) și cupoane.
 * Rulează după `products` (ca liniile de comandă să se lege de produse).
 */
import { eq } from "drizzle-orm";
import { schema } from "../../../src/db";
import { limited, type Ctx, type StepResult } from "../context";
import type { WcCoupon, WcCustomer, WcOrder, WcOrderNote } from "../wc-types";
import { address, conflictUpdateAll, date, emptyToNull, money, Progress } from "../utils";
import { wpIdMap } from "./taxonomies";

export async function customers(ctx: Ctx): Promise<StepResult> {
  const { db, wp, opts } = ctx;
  let n = 0;
  let skipped = 0;
  const iter = wp.paginate<WcCustomer>("wc", "/customers", {
    role: "all",
    orderby: "id",
    order: "asc",
  });
  const progress = new Progress("clienți");
  for await (const c of limited(iter, opts.limit)) {
    const email = (c.email || c.billing?.email || "").trim().toLowerCase();
    if (!email) {
      skipped++;
      continue;
    }
    await db
      .insert(schema.customers)
      .values({
        wpId: c.id,
        email,
        firstName: c.first_name || null,
        lastName: c.last_name || null,
        username: c.username || null,
        phone: c.billing?.phone || null,
        billing: address(c.billing),
        shipping: address(c.shipping),
        isPayingCustomer: c.is_paying_customer,
        wpRaw: c,
        createdAt: date(c.date_created_gmt) ?? new Date(),
      })
      .onConflictDoUpdate({
        target: schema.customers.wpId,
        // Nu suprascriem o parolă setată deja în sistemul nou.
        set: conflictUpdateAll(schema.customers, ["passwordHash"]),
      });
    n++;
    progress.tick();
  }
  return { customers: n, skippedNoEmail: skipped };
}

export async function orders(ctx: Ctx): Promise<StepResult> {
  const { db, wp, opts } = ctx;
  const [customerMap, productMap, variantMap] = await Promise.all([
    wpIdMap(ctx, "customers"),
    wpIdMap(ctx, "products"),
    wpIdMap(ctx, "productVariants"),
  ]);
  let items = 0;
  let notes = 0;
  const total = await wp.count("wc", "/orders", { status: "any" });
  const progress = new Progress("comenzi", opts.limit ? Math.min(opts.limit, total) : total);

  const iter = wp.paginate<WcOrder>("wc", "/orders", {
    status: "any",
    orderby: "id",
    order: "asc",
  });
  for await (const o of limited(iter, opts.limit)) {
    // Meta-uri utile (SmartBill, Colete Online etc.) — fără câmpurile interne care încep cu „_”
    // în afara celor cunoscute ca utile.
    const meta = Object.fromEntries(
      o.meta_data
        .filter((m) => !m.key.startsWith("_") || /smartbill|awb|colet|invoice|factur/i.test(m.key))
        .map((m) => [m.key, m.value]),
    );

    const [row] = await db
      .insert(schema.orders)
      .values({
        wpId: o.id,
        number: o.number || String(o.id),
        status: o.status,
        currency: o.currency || "RON",
        customerId: o.customer_id ? (customerMap.get(o.customer_id) ?? null) : null,
        email: emptyToNull(o.billing?.email?.toLowerCase()),
        billing: address(o.billing),
        shipping: address(o.shipping),
        paymentMethod: emptyToNull(o.payment_method),
        paymentMethodTitle: emptyToNull(o.payment_method_title),
        transactionId: emptyToNull(o.transaction_id),
        total: money(o.total) ?? "0.00",
        totalTax: money(o.total_tax),
        shippingTotal: money(o.shipping_total),
        discountTotal: money(o.discount_total),
        shippingLines: o.shipping_lines,
        feeLines: o.fee_lines,
        couponLines: o.coupon_lines,
        taxLines: o.tax_lines,
        customerNote: emptyToNull(o.customer_note),
        meta,
        paidAt: date(o.date_paid_gmt),
        completedAt: date(o.date_completed_gmt),
        wpRaw: o,
        createdAt: date(o.date_created_gmt) ?? new Date(),
        updatedAt: date(o.date_modified_gmt) ?? new Date(),
      })
      .onConflictDoUpdate({ target: schema.orders.wpId, set: conflictUpdateAll(schema.orders) })
      .returning({ id: schema.orders.id });

    await db.transaction(async (tx) => {
      await tx.delete(schema.orderItems).where(eq(schema.orderItems.orderId, row.id));
      if (o.line_items.length)
        await tx.insert(schema.orderItems).values(
          o.line_items.map((li) => ({
            wpId: li.id,
            orderId: row.id,
            productId: li.product_id ? (productMap.get(li.product_id) ?? null) : null,
            variantId: li.variation_id ? (variantMap.get(li.variation_id) ?? null) : null,
            name: li.name,
            sku: emptyToNull(li.sku),
            quantity: li.quantity,
            price: money(li.price),
            subtotal: money(li.subtotal),
            total: money(li.total),
            totalTax: money(li.total_tax),
            meta: li.meta_data.filter((m) => !m.key.startsWith("_")),
          })),
        );
    });
    items += o.line_items.length;

    if (opts.withOrderNotes) {
      const orderNotes = (await wp.wc<WcOrderNote[]>(`/orders/${o.id}/notes`)).data;
      for (const nt of orderNotes) {
        await db
          .insert(schema.orderNotes)
          .values({
            wpId: nt.id,
            orderId: row.id,
            author: nt.author,
            note: nt.note,
            customerNote: nt.customer_note,
            createdAt: date(nt.date_created_gmt) ?? new Date(),
          })
          .onConflictDoUpdate({
            target: schema.orderNotes.wpId,
            set: conflictUpdateAll(schema.orderNotes),
          });
      }
      notes += orderNotes.length;
    }
    progress.tick();
  }
  return { orders: progress.count, orderItems: items, orderNotes: notes };
}

export async function coupons(ctx: Ctx): Promise<StepResult> {
  const { db, wp, opts } = ctx;
  let n = 0;
  for await (const c of limited(wp.paginate<WcCoupon>("wc", "/coupons"), opts.limit)) {
    await db
      .insert(schema.coupons)
      .values({
        wpId: c.id,
        code: c.code.toLowerCase(),
        discountType: c.discount_type,
        amount: money(c.amount) ?? "0.00",
        description: c.description || null,
        expiresAt: date(c.date_expires_gmt),
        usageLimit: c.usage_limit,
        usageLimitPerUser: c.usage_limit_per_user,
        usageCount: c.usage_count,
        individualUse: c.individual_use,
        freeShipping: c.free_shipping,
        minimumAmount: money(c.minimum_amount),
        maximumAmount: money(c.maximum_amount),
        productWpIds: c.product_ids,
        excludedProductWpIds: c.excluded_product_ids,
        categoryWpIds: c.product_categories,
        excludedCategoryWpIds: c.excluded_product_categories,
        emailRestrictions: c.email_restrictions,
        wpRaw: c,
      })
      .onConflictDoUpdate({ target: schema.coupons.wpId, set: conflictUpdateAll(schema.coupons) });
    n++;
  }
  return { coupons: n };
}
