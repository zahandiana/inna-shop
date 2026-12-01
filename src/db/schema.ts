/**
 * Schema bazei de date INNA SHOP (Postgres + Drizzle).
 *
 * Principii:
 * - Fiecare entitate migrată păstrează `wpId` (ID-ul din WordPress) — unic, ca migrarea
 *   să poată fi rulată de câte ori e nevoie (upsert, fără duplicate).
 * - `wpRaw` păstrează răspunsul original din API, ca să nu pierdem niciun câmp
 *   (meta-uri de plugin, SEO etc.) pe care nu l-am modelat încă explicit.
 * - Sumele de bani sunt `numeric(12,2)` (în Drizzle vin ca string — nu folosim float pentru bani).
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 12, scale: 2 });
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/* ───────────────────────────── Catalog ───────────────────────────── */

export const productTypeEnum = pgEnum("product_type", [
  "simple",
  "variable",
  "grouped",
  "external",
]);
export const stockStatusEnum = pgEnum("stock_status", ["instock", "outofstock", "onbackorder"]);

export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").unique(),
    parentId: integer("parent_id"),
    name: text("name").notNull(),
    slug: varchar("slug", { length: 200 }).notNull().unique(),
    description: text("description"),
    imageUrl: text("image_url"),
    menuOrder: integer("menu_order").notNull().default(0),
    seo: jsonb("seo").$type<SeoMeta>(),
    wpRaw: jsonb("wp_raw"),
    ...timestamps,
  },
  (t) => [index("categories_parent_idx").on(t.parentId)],
);

export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  description: text("description"),
  imageUrl: text("image_url"),
  wpRaw: jsonb("wp_raw"),
  ...timestamps,
});

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  ...timestamps,
});

export const attributes = pgTable("attributes", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  ...timestamps,
});

export const attributeTerms = pgTable(
  "attribute_terms",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id"),
    attributeId: integer("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: varchar("slug", { length: 200 }).notNull(),
    menuOrder: integer("menu_order").notNull().default(0),
  },
  (t) => [
    uniqueIndex("attribute_terms_wp_idx").on(t.attributeId, t.wpId),
    uniqueIndex("attribute_terms_slug_idx").on(t.attributeId, t.slug),
  ],
);

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").unique(),
    type: productTypeEnum("type").notNull().default("simple"),
    status: varchar("status", { length: 20 }).notNull().default("publish"),
    name: text("name").notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    sku: varchar("sku", { length: 100 }),
    description: text("description"),
    shortDescription: text("short_description"),
    price: money("price"),
    regularPrice: money("regular_price"),
    salePrice: money("sale_price"),
    saleFrom: timestamp("sale_from", { withTimezone: true }),
    saleTo: timestamp("sale_to", { withTimezone: true }),
    manageStock: boolean("manage_stock").notNull().default(false),
    stockQuantity: integer("stock_quantity"),
    stockStatus: stockStatusEnum("stock_status").notNull().default("instock"),
    weight: varchar("weight", { length: 20 }),
    dimensions: jsonb("dimensions").$type<{ length?: string; width?: string; height?: string }>(),
    featured: boolean("featured").notNull().default(false),
    catalogVisibility: varchar("catalog_visibility", { length: 20 }).notNull().default("visible"),
    taxStatus: varchar("tax_status", { length: 20 }),
    taxClass: varchar("tax_class", { length: 50 }),
    /** Categoria principală — folosită în URL: /shop/<categorie>/<produs>/ */
    primaryCategoryId: integer("primary_category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    brandId: integer("brand_id").references(() => brands.id, { onDelete: "set null" }),
    /** Atributele produsului așa cum sunt în WooCommerce: [{ name, options, variation, visible }] */
    attributes: jsonb("attributes").$type<ProductAttribute[]>().notNull().default([]),
    defaultAttributes: jsonb("default_attributes").$type<{ name: string; option: string }[]>(),
    upsellWpIds: jsonb("upsell_wp_ids").$type<number[]>(),
    crossSellWpIds: jsonb("cross_sell_wp_ids").$type<number[]>(),
    averageRating: numeric("average_rating", { precision: 3, scale: 2 }),
    ratingCount: integer("rating_count").notNull().default(0),
    totalSales: integer("total_sales").notNull().default(0),
    seo: jsonb("seo").$type<SeoMeta>(),
    /** URL-ul original din WordPress (pentru redirect-uri / verificare SEO) */
    wpPermalink: text("wp_permalink"),
    /**
     * Setat când produsul e modificat în adminul nou. Migrarea din WordPress nu mai
     * suprascrie produsele cu această valoare (adminul devine sursa de adevăr).
     */
    localEditedAt: timestamp("local_edited_at", { withTimezone: true }),
    wpRaw: jsonb("wp_raw"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("products_sku_idx").on(t.sku),
    index("products_status_idx").on(t.status),
    index("products_primary_category_idx").on(t.primaryCategoryId),
    index("products_search_idx").using(
      "gin",
      sql`to_tsvector('simple', ${t.name} || ' ' || coalesce(${t.sku}, ''))`,
    ),
  ],
);

export const productCategories = pgTable(
  "product_categories",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.productId, t.categoryId] })],
);

export const productTags = pgTable(
  "product_tags",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.productId, t.tagId] })],
);

export const productImages = pgTable(
  "product_images",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    wpMediaId: integer("wp_media_id"),
    /** URL-ul original din wp-content/uploads */
    sourceUrl: text("source_url").notNull(),
    alt: text("alt"),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("product_images_unique").on(t.productId, t.sourceUrl)],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").unique(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: varchar("sku", { length: 100 }),
    status: varchar("status", { length: 20 }).notNull().default("publish"),
    price: money("price"),
    regularPrice: money("regular_price"),
    salePrice: money("sale_price"),
    manageStock: boolean("manage_stock").notNull().default(false),
    stockQuantity: integer("stock_quantity"),
    stockStatus: stockStatusEnum("stock_status").notNull().default("instock"),
    /** [{ name: "Mărime", option: "M" }] */
    attributes: jsonb("attributes").$type<{ name: string; option: string }[]>().notNull(),
    imageUrl: text("image_url"),
    weight: varchar("weight", { length: 20 }),
    dimensions: jsonb("dimensions").$type<{ length?: string; width?: string; height?: string }>(),
    menuOrder: integer("menu_order").notNull().default(0),
    wpRaw: jsonb("wp_raw"),
    ...timestamps,
  },
  (t) => [index("product_variants_product_idx").on(t.productId)],
);

export const productReviews = pgTable("product_reviews", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  reviewer: text("reviewer").notNull(),
  reviewerEmail: text("reviewer_email"),
  rating: integer("rating").notNull(),
  content: text("content").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("approved"),
  verified: boolean("verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────────────────────── Clienți & comenzi ───────────────────────────── */

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  username: text("username"),
  phone: varchar("phone", { length: 50 }),
  billing: jsonb("billing").$type<Address>(),
  shipping: jsonb("shipping").$type<Address>(),
  /**
   * Parolele din WordPress NU pot fi exportate prin API. Clienții migrați
   * își vor seta parola prin „Am uitat parola” la prima autentificare.
   */
  passwordHash: text("password_hash"),
  isPayingCustomer: boolean("is_paying_customer").notNull().default(false),
  wpRaw: jsonb("wp_raw"),
  ...timestamps,
});

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").unique(),
    number: varchar("number", { length: 50 }).notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("RON"),
    customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }),
    email: varchar("email", { length: 320 }),
    billing: jsonb("billing").$type<Address>(),
    shipping: jsonb("shipping").$type<Address>(),
    paymentMethod: varchar("payment_method", { length: 100 }),
    paymentMethodTitle: text("payment_method_title"),
    transactionId: text("transaction_id"),
    total: money("total").notNull(),
    totalTax: money("total_tax"),
    shippingTotal: money("shipping_total"),
    discountTotal: money("discount_total"),
    shippingLines: jsonb("shipping_lines"),
    feeLines: jsonb("fee_lines"),
    couponLines: jsonb("coupon_lines"),
    taxLines: jsonb("tax_lines"),
    customerNote: text("customer_note"),
    /** Meta-uri de plugin (SmartBill: serie/număr factură, Colete Online: AWB etc.) */
    meta: jsonb("meta"),
    /** Cheie aleatoare pentru linkul privat al comenzii (clienți fără cont). */
    orderKey: varchar("order_key", { length: 64 }).unique(),
    /** Comenzi plasate pe site-ul nou (nu importate din WordPress). */
    source: varchar("source", { length: 20 }).notNull().default("wordpress"),
    /** Cererea clientului de retragere din contract (OUG 18/2026 — butonul de retragere). */
    withdrawalRequestedAt: timestamp("withdrawal_requested_at", { withTimezone: true }),
    ip: varchar("ip", { length: 64 }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    wpRaw: jsonb("wp_raw"),
    ...timestamps,
  },
  (t) => [
    index("orders_customer_idx").on(t.customerId),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id"),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    sku: varchar("sku", { length: 100 }),
    quantity: integer("quantity").notNull(),
    price: money("price"),
    subtotal: money("subtotal"),
    total: money("total"),
    totalTax: money("total_tax"),
    meta: jsonb("meta"),
  },
  (t) => [uniqueIndex("order_items_wp_idx").on(t.orderId, t.wpId)],
);

export const orderNotes = pgTable("order_notes", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  author: text("author"),
  note: text("note").notNull(),
  customerNote: boolean("customer_note").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Facturi emise prin programul de facturare (SmartBill). O comandă are cel mult o
 * factură activă (status issued); o factură stornată rămâne în istoric, iar storno-ul
 * are propriul rând cu kind = "storno".
 */
export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 30 }).notNull(),
    /** invoice | storno */
    kind: varchar("kind", { length: 20 }).notNull().default("invoice"),
    /** pending | issued | failed | uncertain (SmartBill n-a răspuns; de verificat) | reversed */
    status: varchar("status", { length: 20 }).notNull(),
    series: varchar("series", { length: 30 }),
    number: varchar("number", { length: 30 }),
    total: money("total"),
    /** Pentru storno: factura stornată. */
    reversesId: integer("reverses_id"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    /** Ce s-a trimis la furnizor (fără chei), pentru verificări. */
    request: jsonb("request"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("invoices_order_idx").on(t.orderId),
    index("invoices_status_idx").on(t.status),
    uniqueIndex("invoices_one_active_idx")
      .on(t.orderId)
      .where(sql`${t.kind} = 'invoice' and ${t.status} in ('pending', 'issued', 'uncertain')`),
  ],
);

/**
 * Expedieri (AWB). Acum se introduc manual din admin; integrarea Colete Online
 * le va crea automat (provider = "coleteonline").
 */
export const shipments = pgTable(
  "shipments",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** manual | coleteonline */
    provider: varchar("provider", { length: 30 }).notNull().default("manual"),
    courier: varchar("courier", { length: 60 }).notNull(),
    awb: varchar("awb", { length: 80 }).notNull(),
    trackingUrl: text("tracking_url"),
    /** active | cancelled */
    status: varchar("status", { length: 20 }).notNull().default("active"),
    /** suma de încasat de curier la ramburs */
    codAmount: money("cod_amount"),
    createdBy: text("created_by"),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    meta: jsonb("meta"),
    ...timestamps,
  },
  (t) => [index("shipments_order_idx").on(t.orderId), index("shipments_awb_idx").on(t.awb)],
);

export const coupons = pgTable("coupons", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  code: varchar("code", { length: 100 }).notNull().unique(),
  discountType: varchar("discount_type", { length: 30 }).notNull(),
  amount: money("amount").notNull(),
  description: text("description"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  usageLimit: integer("usage_limit"),
  usageLimitPerUser: integer("usage_limit_per_user"),
  usageCount: integer("usage_count").notNull().default(0),
  individualUse: boolean("individual_use").notNull().default(false),
  freeShipping: boolean("free_shipping").notNull().default(false),
  minimumAmount: money("minimum_amount"),
  maximumAmount: money("maximum_amount"),
  productWpIds: jsonb("product_wp_ids").$type<number[]>(),
  excludedProductWpIds: jsonb("excluded_product_wp_ids").$type<number[]>(),
  categoryWpIds: jsonb("category_wp_ids").$type<number[]>(),
  excludedCategoryWpIds: jsonb("excluded_category_wp_ids").$type<number[]>(),
  emailRestrictions: jsonb("email_restrictions").$type<string[]>(),
  wpRaw: jsonb("wp_raw"),
  ...timestamps,
});

/* ───────────────────────────── Conținut ───────────────────────────── */

export const contentTypeEnum = pgEnum("content_type", ["page", "post"]);

export const contents = pgTable(
  "contents",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").notNull(),
    type: contentTypeEnum("type").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("publish"),
    /** Calea din URL, fără slash la capete: „despre-noi” sau „blog/articol” */
    path: varchar("path", { length: 500 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    title: text("title").notNull(),
    /** HTML randat de WordPress (Elementor inclus), cu URL-urile de media rescrise local */
    contentHtml: text("content_html"),
    excerpt: text("excerpt"),
    parentWpId: integer("parent_wp_id"),
    menuOrder: integer("menu_order").notNull().default(0),
    template: varchar("template", { length: 200 }),
    featuredImageUrl: text("featured_image_url"),
    seo: jsonb("seo").$type<SeoMeta>(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    modifiedAt: timestamp("modified_at", { withTimezone: true }),
    wpRaw: jsonb("wp_raw"),
  },
  (t) => [
    uniqueIndex("contents_wp_idx").on(t.type, t.wpId),
    uniqueIndex("contents_path_idx").on(t.path),
  ],
);

export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  wpId: integer("wp_id").unique(),
  sourceUrl: text("source_url").notNull().unique(),
  /** Calea locală după descărcare, ex. /uploads/2024/05/poza.jpg */
  localPath: text("local_path"),
  mimeType: varchar("mime_type", { length: 100 }),
  title: text("title"),
  alt: text("alt"),
  width: integer("width"),
  height: integer("height"),
  fileSize: integer("file_size"),
  downloadedAt: timestamp("downloaded_at", { withTimezone: true }),
});

/* ───────────── Istoric prețuri (regula „cel mai mic preț din ultimele 30 de zile”) ───────────── */

export const priceHistory = pgTable(
  "price_history",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    price: money("price"),
    regularPrice: money("regular_price"),
    source: varchar("source", { length: 20 }).notNull().default("admin"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("price_history_product_idx").on(t.productId, t.changedAt)],
);

/* ───────────── Administrare ───────────── */

export const adminRoleEnum = pgEnum("admin_role", ["owner", "editor", "orders"]);

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: text("name").notNull(),
  /** scrypt: „salt:hash” în hex */
  passwordHash: text("password_hash").notNull(),
  role: adminRoleEnum("role").notNull().default("editor"),
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  ...timestamps,
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: serial("id").primaryKey(),
    /** SHA-256 al token-ului din cookie — token-ul în clar nu se salvează. */
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
  },
  (t) => [index("admin_sessions_user_idx").on(t.userId)],
);

/* ───────────────────────────── SEO & sistem ───────────────────────────── */

export const redirects = pgTable("redirects", {
  id: serial("id").primaryKey(),
  /** Calea veche, normalizată: începe cu „/”, fără slash final */
  fromPath: varchar("from_path", { length: 1000 }).notNull().unique(),
  toPath: varchar("to_path", { length: 1000 }).notNull(),
  statusCode: integer("status_code").notNull().default(301),
  source: varchar("source", { length: 50 }).notNull().default("migration"),
  ...timestamps,
});

/** Setări de magazin migrate (general, livrare, taxe, metode de plată) — cheie → JSON */
export const settings = pgTable("settings", {
  key: varchar("key", { length: 200 }).primaryKey(),
  value: jsonb("value").notNull(),
  ...timestamps,
});

export const migrationRuns = pgTable("migration_runs", {
  id: serial("id").primaryKey(),
  step: varchar("step", { length: 50 }).notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ok: boolean("ok"),
  stats: jsonb("stats").$type<Record<string, number>>(),
  error: text("error"),
});

/* ───────────────────────────── Relații ───────────────────────────── */

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: "category_parent",
  }),
  children: many(categories, { relationName: "category_parent" }),
  products: many(productCategories),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  primaryCategory: one(categories, {
    fields: [products.primaryCategoryId],
    references: [categories.id],
  }),
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  images: many(productImages),
  variants: many(productVariants),
  categories: many(productCategories),
  tags: many(productTags),
  reviews: many(productReviews),
  priceHistory: many(priceHistory),
}));

export const priceHistoryRelations = relations(priceHistory, ({ one }) => ({
  product: one(products, { fields: [priceHistory.productId], references: [products.id] }),
}));

export const adminSessionsRelations = relations(adminSessions, ({ one }) => ({
  user: one(adminUsers, { fields: [adminSessions.userId], references: [adminUsers.id] }),
}));

export const productCategoriesRelations = relations(productCategories, ({ one }) => ({
  product: one(products, { fields: [productCategories.productId], references: [products.id] }),
  category: one(categories, {
    fields: [productCategories.categoryId],
    references: [categories.id],
  }),
}));

export const productTagsRelations = relations(productTags, ({ one }) => ({
  product: one(products, { fields: [productTags.productId], references: [products.id] }),
  tag: one(tags, { fields: [productTags.tagId], references: [tags.id] }),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const productReviewsRelations = relations(productReviews, ({ one }) => ({
  product: one(products, { fields: [productReviews.productId], references: [products.id] }),
}));

export const brandsRelations = relations(brands, ({ many }) => ({
  products: many(products),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  items: many(orderItems),
  notes: many(orderNotes),
  invoices: many(invoices),
  shipments: many(shipments),
}));

export const shipmentsRelations = relations(shipments, ({ one }) => ({
  order: one(orders, { fields: [shipments.orderId], references: [orders.id] }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
  variant: one(productVariants, {
    fields: [orderItems.variantId],
    references: [productVariants.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one }) => ({
  order: one(orders, { fields: [invoices.orderId], references: [orders.id] }),
}));

export const orderNotesRelations = relations(orderNotes, ({ one }) => ({
  order: one(orders, { fields: [orderNotes.orderId], references: [orders.id] }),
}));

export const attributesRelations = relations(attributes, ({ many }) => ({
  terms: many(attributeTerms),
}));

export const attributeTermsRelations = relations(attributeTerms, ({ one }) => ({
  attribute: one(attributes, {
    fields: [attributeTerms.attributeId],
    references: [attributes.id],
  }),
}));

/* ───────────────────────────── Tipuri JSON ───────────────────────────── */

export type Address = {
  firstName?: string;
  lastName?: string;
  company?: string;
  /** Cod fiscal (persoană juridică) */
  cui?: string;
  /** Nr. Registrul Comerțului */
  regCom?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  email?: string;
  phone?: string;
};

export type ProductAttribute = {
  wpId: number;
  name: string;
  options: string[];
  visible: boolean;
  variation: boolean;
  position: number;
};

export type SeoMeta = {
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  noindex?: boolean;
};
