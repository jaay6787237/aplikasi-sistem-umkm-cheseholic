-- Cheeseholic PostgreSQL Schema for Neon & Cloud SQL
-- Jalankan script ini di Neon SQL Editor (atau gunakan `npx drizzle-kit push --config=src/db/drizzle.config.ts`)

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "email" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "outlets" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "short_name" text NOT NULL,
  "hours" text NOT NULL,
  "location" text NOT NULL,
  "address" text NOT NULL,
  "phone" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "orders" (
  "id" text PRIMARY KEY NOT NULL,
  "created_at_label" text NOT NULL,
  "outlet_id" text NOT NULL REFERENCES "public"."outlets"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  "outlet_name" text NOT NULL,
  "customer_name" text NOT NULL,
  "customer_phone" text NOT NULL,
  "delivery_mode" text NOT NULL,
  "address" text,
  "notes" text,
  "payment_method" text NOT NULL,
  "payment_status" text NOT NULL,
  "items" jsonb NOT NULL,
  "total_qty" integer NOT NULL,
  "total_price" integer NOT NULL,
  "status" text NOT NULL,
  "read_by_outlet" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "inventory_items" (
  "id" text PRIMARY KEY NOT NULL,
  "outlet_id" text NOT NULL REFERENCES "public"."outlets"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  "product_id" text NOT NULL,
  "product_name" text NOT NULL,
  "stock" integer NOT NULL,
  "min_stock" integer NOT NULL,
  "max_stock" integer NOT NULL,
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "dispatch_logs" (
  "id" text PRIMARY KEY NOT NULL,
  "timestamp" text NOT NULL,
  "from_outlet_or_kitchen" text NOT NULL,
  "target_outlet_id" text NOT NULL REFERENCES "public"."outlets"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  "target_outlet_name" text NOT NULL,
  "product_id" text NOT NULL,
  "product_name" text NOT NULL,
  "quantity" integer NOT NULL,
  "courier_name" text NOT NULL,
  "courier_phone" text DEFAULT '' NOT NULL,
  "status" text NOT NULL,
  "notes" text,
  "updated_at" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_orders_outlet_id" ON "orders" ("outlet_id");
CREATE INDEX IF NOT EXISTS "idx_inventory_outlet_id" ON "inventory_items" ("outlet_id");
CREATE INDEX IF NOT EXISTS "idx_dispatch_target_outlet_id" ON "dispatch_logs" ("target_outlet_id");

-- Initial Seed: 5 Outlet Resmi Cheeseholic Bandar Lampung
INSERT INTO "outlets" ("id", "name", "short_name", "hours", "location", "address", "phone")
VALUES
  ('kedaton', 'Outlet Kedaton', 'Kedaton', '08.00 – 22.00 WIB', 'Seberang Eiger / Bebek H. Slamet / Topshop', 'Jl. ZA. Pagar Alam, Kedaton, Bandar Lampung', '0895-4114-22626'),
  ('pahoman', 'Outlet Pahoman', 'Pahoman', '11.00 – 19.00 WIB', 'Depan Kolam Renang / Stadion Pahoman', 'Jl. Way Lubuk, Pahoman, Bandar Lampung', '0821-7890-1122'),
  ('uin-sukarame', 'Outlet UIN Sukarame', 'UIN', '11.00 – 19.00 WIB', 'Seberang Geprek Masboy, Jl. Endro Suratmin', 'Jl. Endro Suratmin, Sukarame, Bandar Lampung', '0852-6633-4455'),
  ('korpri', 'Outlet Korpri', 'Korpri', '12.00 – 20.00 WIB', 'Samping Tiara Parfum, Jl. Ryacudu', 'Jl. Ryacudu, Korpri, Sukarame, Bandar Lampung', '0813-9988-7766'),
  ('navara', 'Outlet Navara Foodpark', 'Navara', '12.00 – 20.00 WIB', 'Navara Foodpark / Navara Citypark', 'Pusat Kuliner Hits Navara, Bandar Lampung', '0857-1122-3344')
ON CONFLICT ("id") DO NOTHING;
