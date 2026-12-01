CREATE TYPE "public"."content_type" AS ENUM('page', 'post');--> statement-breakpoint
CREATE TYPE "public"."product_type" AS ENUM('simple', 'variable', 'grouped', 'external');--> statement-breakpoint
CREATE TYPE "public"."stock_status" AS ENUM('instock', 'outofstock', 'onbackorder');--> statement-breakpoint
CREATE TABLE "attribute_terms" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"attribute_id" integer NOT NULL,
	"name" text NOT NULL,
	"slug" varchar(200) NOT NULL,
	"menu_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"name" text NOT NULL,
	"slug" varchar(200) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attributes_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "attributes_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"name" text NOT NULL,
	"slug" varchar(200) NOT NULL,
	"description" text,
	"image_url" text,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brands_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "brands_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"parent_id" integer,
	"name" text NOT NULL,
	"slug" varchar(200) NOT NULL,
	"description" text,
	"image_url" text,
	"menu_order" integer DEFAULT 0 NOT NULL,
	"seo" jsonb,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "contents" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer NOT NULL,
	"type" "content_type" NOT NULL,
	"status" varchar(20) DEFAULT 'publish' NOT NULL,
	"path" varchar(500) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"title" text NOT NULL,
	"content_html" text,
	"excerpt" text,
	"parent_wp_id" integer,
	"menu_order" integer DEFAULT 0 NOT NULL,
	"template" varchar(200),
	"featured_image_url" text,
	"seo" jsonb,
	"published_at" timestamp with time zone,
	"modified_at" timestamp with time zone,
	"wp_raw" jsonb
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"code" varchar(100) NOT NULL,
	"discount_type" varchar(30) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"description" text,
	"expires_at" timestamp with time zone,
	"usage_limit" integer,
	"usage_limit_per_user" integer,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"individual_use" boolean DEFAULT false NOT NULL,
	"free_shipping" boolean DEFAULT false NOT NULL,
	"minimum_amount" numeric(12, 2),
	"maximum_amount" numeric(12, 2),
	"product_wp_ids" jsonb,
	"excluded_product_wp_ids" jsonb,
	"category_wp_ids" jsonb,
	"excluded_category_wp_ids" jsonb,
	"email_restrictions" jsonb,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"email" varchar(320) NOT NULL,
	"first_name" text,
	"last_name" text,
	"username" text,
	"phone" varchar(50),
	"billing" jsonb,
	"shipping" jsonb,
	"password_hash" text,
	"is_paying_customer" boolean DEFAULT false NOT NULL,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "customers_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"source_url" text NOT NULL,
	"local_path" text,
	"mime_type" varchar(100),
	"title" text,
	"alt" text,
	"width" integer,
	"height" integer,
	"file_size" integer,
	"downloaded_at" timestamp with time zone,
	CONSTRAINT "media_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "media_source_url_unique" UNIQUE("source_url")
);
--> statement-breakpoint
CREATE TABLE "migration_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"step" varchar(50) NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"stats" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"order_id" integer NOT NULL,
	"product_id" integer,
	"variant_id" integer,
	"name" text NOT NULL,
	"sku" varchar(100),
	"quantity" integer NOT NULL,
	"price" numeric(12, 2),
	"subtotal" numeric(12, 2),
	"total" numeric(12, 2),
	"total_tax" numeric(12, 2),
	"meta" jsonb
);
--> statement-breakpoint
CREATE TABLE "order_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"order_id" integer NOT NULL,
	"author" text,
	"note" text NOT NULL,
	"customer_note" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_notes_wp_id_unique" UNIQUE("wp_id")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"number" varchar(50) NOT NULL,
	"status" varchar(30) NOT NULL,
	"currency" varchar(3) DEFAULT 'RON' NOT NULL,
	"customer_id" integer,
	"email" varchar(320),
	"billing" jsonb,
	"shipping" jsonb,
	"payment_method" varchar(100),
	"payment_method_title" text,
	"transaction_id" text,
	"total" numeric(12, 2) NOT NULL,
	"total_tax" numeric(12, 2),
	"shipping_total" numeric(12, 2),
	"discount_total" numeric(12, 2),
	"shipping_lines" jsonb,
	"fee_lines" jsonb,
	"coupon_lines" jsonb,
	"tax_lines" jsonb,
	"customer_note" text,
	"meta" jsonb,
	"paid_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_wp_id_unique" UNIQUE("wp_id")
);
--> statement-breakpoint
CREATE TABLE "product_categories" (
	"product_id" integer NOT NULL,
	"category_id" integer NOT NULL,
	CONSTRAINT "product_categories_product_id_category_id_pk" PRIMARY KEY("product_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"wp_media_id" integer,
	"source_url" text NOT NULL,
	"alt" text,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"product_id" integer NOT NULL,
	"reviewer" text NOT NULL,
	"reviewer_email" text,
	"rating" integer NOT NULL,
	"content" text NOT NULL,
	"status" varchar(20) DEFAULT 'approved' NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_reviews_wp_id_unique" UNIQUE("wp_id")
);
--> statement-breakpoint
CREATE TABLE "product_tags" (
	"product_id" integer NOT NULL,
	"tag_id" integer NOT NULL,
	CONSTRAINT "product_tags_product_id_tag_id_pk" PRIMARY KEY("product_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"product_id" integer NOT NULL,
	"sku" varchar(100),
	"status" varchar(20) DEFAULT 'publish' NOT NULL,
	"price" numeric(12, 2),
	"regular_price" numeric(12, 2),
	"sale_price" numeric(12, 2),
	"manage_stock" boolean DEFAULT false NOT NULL,
	"stock_quantity" integer,
	"stock_status" "stock_status" DEFAULT 'instock' NOT NULL,
	"attributes" jsonb NOT NULL,
	"image_url" text,
	"weight" varchar(20),
	"dimensions" jsonb,
	"menu_order" integer DEFAULT 0 NOT NULL,
	"wp_raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_variants_wp_id_unique" UNIQUE("wp_id")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"type" "product_type" DEFAULT 'simple' NOT NULL,
	"status" varchar(20) DEFAULT 'publish' NOT NULL,
	"name" text NOT NULL,
	"slug" varchar(255) NOT NULL,
	"sku" varchar(100),
	"description" text,
	"short_description" text,
	"price" numeric(12, 2),
	"regular_price" numeric(12, 2),
	"sale_price" numeric(12, 2),
	"sale_from" timestamp with time zone,
	"sale_to" timestamp with time zone,
	"manage_stock" boolean DEFAULT false NOT NULL,
	"stock_quantity" integer,
	"stock_status" "stock_status" DEFAULT 'instock' NOT NULL,
	"weight" varchar(20),
	"dimensions" jsonb,
	"featured" boolean DEFAULT false NOT NULL,
	"catalog_visibility" varchar(20) DEFAULT 'visible' NOT NULL,
	"tax_status" varchar(20),
	"tax_class" varchar(50),
	"primary_category_id" integer,
	"brand_id" integer,
	"attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_attributes" jsonb,
	"upsell_wp_ids" jsonb,
	"cross_sell_wp_ids" jsonb,
	"average_rating" numeric(3, 2),
	"rating_count" integer DEFAULT 0 NOT NULL,
	"total_sales" integer DEFAULT 0 NOT NULL,
	"seo" jsonb,
	"wp_permalink" text,
	"wp_raw" jsonb,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "redirects" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_path" varchar(1000) NOT NULL,
	"to_path" varchar(1000) NOT NULL,
	"status_code" integer DEFAULT 301 NOT NULL,
	"source" varchar(50) DEFAULT 'migration' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redirects_from_path_unique" UNIQUE("from_path")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" varchar(200) PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" serial PRIMARY KEY NOT NULL,
	"wp_id" integer,
	"name" text NOT NULL,
	"slug" varchar(200) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_wp_id_unique" UNIQUE("wp_id"),
	CONSTRAINT "tags_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "attribute_terms" ADD CONSTRAINT "attribute_terms_attribute_id_attributes_id_fk" FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_notes" ADD CONSTRAINT "order_notes_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tags" ADD CONSTRAINT "product_tags_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tags" ADD CONSTRAINT "product_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_primary_category_id_categories_id_fk" FOREIGN KEY ("primary_category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attribute_terms_wp_idx" ON "attribute_terms" USING btree ("attribute_id","wp_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attribute_terms_slug_idx" ON "attribute_terms" USING btree ("attribute_id","slug");--> statement-breakpoint
CREATE INDEX "categories_parent_idx" ON "categories" USING btree ("parent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contents_wp_idx" ON "contents" USING btree ("type","wp_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contents_path_idx" ON "contents" USING btree ("path");--> statement-breakpoint
CREATE UNIQUE INDEX "order_items_wp_idx" ON "order_items" USING btree ("order_id","wp_id");--> statement-breakpoint
CREATE INDEX "orders_customer_idx" ON "orders" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "orders_created_idx" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "product_images_unique" ON "product_images" USING btree ("product_id","source_url");--> statement-breakpoint
CREATE INDEX "product_variants_product_idx" ON "product_variants" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "products_sku_idx" ON "products" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "products_status_idx" ON "products" USING btree ("status");--> statement-breakpoint
CREATE INDEX "products_primary_category_idx" ON "products" USING btree ("primary_category_id");--> statement-breakpoint
CREATE INDEX "products_search_idx" ON "products" USING gin (to_tsvector('simple', "name" || ' ' || coalesce("sku", '')));