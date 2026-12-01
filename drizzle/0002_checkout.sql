ALTER TABLE "orders" ADD COLUMN "order_key" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "source" varchar(20) DEFAULT 'wordpress' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "withdrawal_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "ip" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_order_key_unique" UNIQUE("order_key");