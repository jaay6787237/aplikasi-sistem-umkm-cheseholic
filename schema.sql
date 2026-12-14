-- =============================================================================
-- CHEESEHOLIC MULTI-OUTLET POS, ONLINE ORDERING & INVENTORY SCHEMA
-- Target Database: Neon PostgreSQL (compatible with PostgreSQL 15+)
-- =============================================================================

BEGIN;

-- 1. Outlets (5 Cabang Resmi Cheeseholic Bandar Lampung)
CREATE TABLE IF NOT EXISTS outlets (
  id TEXT PRIMARY KEY,
  branch_code VARCHAR(10) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL DEFAULT '',
  hours TEXT NOT NULL DEFAULT '08.00 – 22.00 WIB',
  location TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users (Admin Pusat, Pegawai Outlet per Cabang, & Dapur Pusat)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT UNIQUE,
  email TEXT,
  username VARCHAR(100) UNIQUE,
  name TEXT,
  password_hash TEXT,
  role VARCHAR(30) CHECK (
    role IN (
      'admin_pusat',
      'pegawai_outlet',
      'dapur_pusat',
      'pusat',
      'outlet',
      'dapur',
      'admin',
      'kitchen'
    )
  ),
  outlet_id TEXT REFERENCES outlets(id) ON DELETE SET NULL,
  badge_color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pegawai_outlet_requires_outlet
    CHECK (role NOT IN ('pegawai_outlet', 'outlet') OR outlet_id IS NOT NULL)
);

-- 3. Products (12 Varian Cheesecake Box @ Rp 25.000)
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 25000,
  image_url TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Outlet Inventory (Stok Real-Time per Cabang & Produk)
CREATE TABLE IF NOT EXISTS outlet_inventory (
  id SERIAL PRIMARY KEY,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  min_stock_threshold INTEGER NOT NULL DEFAULT 5,
  max_capacity INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_outlet_inventory_outlet_product UNIQUE (outlet_id, product_id)
);

-- 5. Orders (Transaksi Pembeli & Kode Verifikasi Cabang)
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_code VARCHAR(32) NOT NULL UNIQUE,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE RESTRICT,
  outlet_name TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_mode TEXT NOT NULL DEFAULT 'takeaway',
  address TEXT,
  notes TEXT,
  total_qty INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL DEFAULT 0,
  total_price INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'QRIS',
  payment_status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VERIFICATION',
  read_by_outlet BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at_label TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks Pencarian Cepat Verifikasi Kode Pesanan & Isolasi Cabang
CREATE INDEX IF NOT EXISTS idx_orders_code_outlet ON orders (order_code, outlet_id);
CREATE INDEX IF NOT EXISTS idx_orders_outlet_status ON orders (outlet_id, status, created_at DESC);

-- 6. Order Items (Detail Item per Pesanan)
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL DEFAULT 25000,
  subtotal INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

-- 7. Stock Logs (Audit Trail Pengurangan & Restock Inventaris)
CREATE TABLE IF NOT EXISTS stock_logs (
  id SERIAL PRIMARY KEY,
  outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  change_amount INTEGER NOT NULL,
  reason VARCHAR(32) NOT NULL CHECK (reason IN ('ORDER_VERIFIED', 'RESTOCK', 'ADJUSTMENT')),
  note TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_logs_outlet_created ON stock_logs (outlet_id, created_at DESC);

-- 8. Dispatch Logs (Log Pengiriman Stok Dapur Pusat -> Outlet via Driver Online)
CREATE TABLE IF NOT EXISTS dispatch_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  from_outlet_or_kitchen TEXT NOT NULL,
  target_outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  target_outlet_name TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  courier_name TEXT NOT NULL,
  courier_phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- SEED DATA AWAL: 5 CABANG OUTLET CHEESEHOLIC
-- =============================================================================
INSERT INTO outlets (id, branch_code, name, short_name, hours, location, address, phone, is_active)
VALUES
  ('kedaton', 'KDT', 'Outlet Kedaton', 'Kedaton', '08.00 – 22.00 WIB', 'Seberang Eiger / Bebek H. Slamet / Topshop', 'Jl. ZA. Pagar Alam, Kedaton, Bandar Lampung', '0895-4114-22626', TRUE),
  ('pahoman', 'PHM', 'Outlet Pahoman', 'Pahoman', '11.00 – 19.00 WIB', 'Depan Kolam Renang / Stadion Pahoman', 'Jl. Way Lubuk, Pahoman, Bandar Lampung', '0821-7890-1122', TRUE),
  ('uin-sukarame', 'UIN', 'Outlet UIN Sukarame', 'UIN', '11.00 – 19.00 WIB', 'Seberang Geprek Masboy, Jl. Endro Suratmin', 'Jl. Endro Suratmin, Sukarame, Bandar Lampung', '0852-6633-4455', TRUE),
  ('korpri', 'KPR', 'Outlet Korpri', 'Korpri', '12.00 – 20.00 WIB', 'Samping Tiara Parfum, Jl. Ryacudu', 'Jl. Ryacudu, Korpri, Sukarame, Bandar Lampung', '0813-9988-7766', TRUE),
  ('navara', 'NVR', 'Outlet Navara Foodpark', 'Navara', '12.00 – 20.00 WIB', 'Navara Foodpark / Navara Citypark', 'Pusat Kuliner Hits Navara, Bandar Lampung', '0857-1122-3344', TRUE)
ON CONFLICT (id) DO UPDATE SET
  branch_code = EXCLUDED.branch_code,
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  address = EXCLUDED.address,
  is_active = EXCLUDED.is_active;

-- =============================================================================
-- SEED DATA AWAL: AKUN DEMO ADMIN PUSAT, DAPUR PUSAT & 5 PEGAWAI OUTLET
-- Format hash: scrypt `<salt>:<hexKey>` (sesuai autentikasi server)
-- =============================================================================
INSERT INTO users (uid, email, username, name, password_hash, role, outlet_id, badge_color)
VALUES
  ('acc-admin', 'admin.pusat@cheeseholic.id', 'admin.pusat', 'Admin Pusat & Management', '1d164fbae397c5fb1c0743353f408d6a:4f1ce91e70cd71005ab3d3de476e35e9ad584016e540c8f2cbbc751662d08a5f224fbb2b0c3717973bc2cd36d61c36b6d60264917146df72a348957d13b40a3a', 'admin_pusat', NULL, 'bg-[#311309] text-[#FFC700]'),
  ('acc-kitchen', 'dapur.pusat@cheeseholic.id', 'dapur.pusat', 'Pusat Produksi (Dapur Utama)', 'c7ebd8451d9afe3372ceb585b9280276:e37a4ae1a3d6353685e664035d27e1b084792c7978cbf801b6e850fafe89f6dafd3f209f81b609ac61f6569f835fc4c3e0b3750c3cd80fa3e4febc8aedeac8a3', 'dapur_pusat', NULL, 'bg-amber-600 text-white'),
  ('acc-kedaton', 'outlet.kedaton@cheeseholic.id', 'outlet.kedaton', 'Outlet Kedaton', 'b90deb5f77f955bfa9691116c15b72cb:f6957ca3382da2e0c5bbecc01c41114389e503a5616f4cbda41dc6708a4c9c021eb9b6599c17d549e8bd1a727d2c5ba1d3982b076a57eb0793da94c35de439ae', 'pegawai_outlet', 'kedaton', 'bg-emerald-600 text-white'),
  ('acc-pahoman', 'outlet.pahoman@cheeseholic.id', 'outlet.pahoman', 'Outlet Pahoman', 'ea3445d7a692de3e1c9f133dec088b6c:5a688df265aef3889da82209a6318e892fc4a76d000544ff31d83c750b610d1587307ac7ad69224434f8ac31b586cb77a3f3563019903a4dce16ed65b637af4f', 'pegawai_outlet', 'pahoman', 'bg-[#311309] text-white'),
  ('acc-uin', 'outlet.uin@cheeseholic.id', 'outlet.uin', 'Outlet UIN Sukarame', 'e4844ce68947d4400b3497fb110cd77e:cc6ef5303973209c9b5ecff8da98e982c2528cb3d41394ba52f94699c80ae305438d25005787ebbdca12c8278afa84351c9e1f7b9b958c79c1a3b6940075aa6b', 'pegawai_outlet', 'uin-sukarame', 'bg-purple-600 text-white'),
  ('acc-korpri', 'outlet.korpri@cheeseholic.id', 'outlet.korpri', 'Outlet Korpri', '851cfe19466182936ca11eb4a011308f:953bfb8e58690f07ab3a0716faa67bb3cb93bf4e96c45967be952f1b0b7de26e95a51ed1f9a2da962766218b846d0faf83f9ffb1fff857d54b293f87f978c28e', 'pegawai_outlet', 'korpri', 'bg-blue-600 text-white'),
  ('acc-navara', 'outlet.navara@cheeseholic.id', 'outlet.navara', 'Outlet Navara', '3c8a35394569bfb8c7f1cc49761b8b2d:38f1db89e61ffa321af142fd4f0c8190cfcbbc554610dbd056068b5ba5ac9395a27b57511441e3521be43307b4e74a05cb0deaa4132737ed0a9b339784cc2315', 'pegawai_outlet', 'navara', 'bg-[#311309] text-white')
ON CONFLICT (username) DO NOTHING;

-- =============================================================================
-- SEED DATA AWAL: 12 VARIAN PRODUK CHEESEHOLIC (Rp 25.000)
-- =============================================================================
INSERT INTO products (id, name, category, price, image_url, subtitle, is_available)
VALUES
  ('lotus-biscoff', 'Lotus Biscoff', 'best', 25000, '/assets/products/lotus-biscoff.jpg', 'Biskuit rempah karamel & keju gurih', TRUE),
  ('dark-choco', 'Dark Choco', 'choco', 25000, '/assets/products/dark-choco.jpg', 'Ganache cokelat pekat & choco chips', TRUE),
  ('choco-cheese', 'Choco Cheese', 'choco', 25000, '/assets/products/choco-cheese.jpg', 'Perpaduan keju parut & cokelat lezat', TRUE),
  ('choco-crunchy', 'Choco Crunchy', 'choco', 25000, '/assets/products/choco-crunchy.jpg', 'Malt cokelat renyah berlimpah', TRUE),
  ('strawberry-cheese', 'Strawberry Cheese', 'cheese', 25000, '/assets/products/strawberry-cheese.jpg', 'Segar buah strawberry & keju melimpah', TRUE),
  ('strawberry-sweet', 'Strawberry Sweet', 'cheese', 25000, '/assets/products/strawberry-sweet.jpg', 'Full selai manis strawberry segar', TRUE),
  ('cheese-lover', 'Cheese Lover', 'cheese', 25000, '/assets/products/cheese-lover.jpg', 'Ekstra ganda parutan keju cheddar', TRUE),
  ('caramel-dulce', 'Caramel Dulce', 'best', 25000, '/assets/products/caramel-dulce.jpg', 'Saus karamel lembut & kacang panggang', TRUE),
  ('classic-tiramisu', 'Classic Tiramisu', 'coffee', 25000, '/assets/products/classic-tiramisu.jpg', 'Bubuk kakao asli & espresso Lampung', TRUE),
  ('tiramisu-glaze', 'Tiramisu Glaze', 'coffee', 25000, '/assets/products/tiramisu-glaze.jpg', 'Lapisan tiramisu lembut aroma kopi', TRUE),
  ('oreo', 'Oreo', 'best', 25000, '/assets/products/oreo.jpg', 'Remahan biskuit hitam favorit keluarga', TRUE),
  ('matcha-greentea', 'Matcha Greentea', 'coffee', 25000, '/assets/products/matcha-greentea.jpg', 'Bubuk matcha otentik harum khas Jepang', TRUE)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- SEED DATA AWAL: INVENTARIS 5 CABANG x 12 PRODUK
-- =============================================================================
INSERT INTO outlet_inventory (outlet_id, product_id, stock_qty, min_stock_threshold, max_capacity)
VALUES
  -- Kedaton (KDT)
  ('kedaton', 'lotus-biscoff', 3, 5, 30),
  ('kedaton', 'dark-choco', 18, 5, 30),
  ('kedaton', 'choco-cheese', 12, 5, 30),
  ('kedaton', 'choco-crunchy', 2, 5, 30),
  ('kedaton', 'strawberry-cheese', 14, 5, 30),
  ('kedaton', 'strawberry-sweet', 16, 5, 30),
  ('kedaton', 'cheese-lover', 22, 5, 30),
  ('kedaton', 'caramel-dulce', 15, 5, 30),
  ('kedaton', 'classic-tiramisu', 4, 5, 30),
  ('kedaton', 'tiramisu-glaze', 10, 5, 30),
  ('kedaton', 'oreo', 19, 5, 30),
  ('kedaton', 'matcha-greentea', 2, 5, 30),
  -- Pahoman (PHM)
  ('pahoman', 'lotus-biscoff', 2, 5, 25),
  ('pahoman', 'dark-choco', 8, 5, 25),
  ('pahoman', 'choco-cheese', 6, 5, 25),
  ('pahoman', 'choco-crunchy', 0, 5, 25),
  ('pahoman', 'strawberry-cheese', 10, 5, 25),
  ('pahoman', 'strawberry-sweet', 12, 5, 25),
  ('pahoman', 'cheese-lover', 14, 5, 25),
  ('pahoman', 'caramel-dulce', 9, 5, 25),
  ('pahoman', 'classic-tiramisu', 1, 5, 25),
  ('pahoman', 'tiramisu-glaze', 7, 5, 25),
  ('pahoman', 'oreo', 15, 5, 25),
  ('pahoman', 'matcha-greentea', 0, 5, 25),
  -- UIN Sukarame (UIN)
  ('uin-sukarame', 'lotus-biscoff', 10, 5, 30),
  ('uin-sukarame', 'dark-choco', 14, 5, 30),
  ('uin-sukarame', 'choco-cheese', 15, 5, 30),
  ('uin-sukarame', 'choco-crunchy', 4, 5, 30),
  ('uin-sukarame', 'strawberry-cheese', 18, 5, 30),
  ('uin-sukarame', 'strawberry-sweet', 11, 5, 30),
  ('uin-sukarame', 'cheese-lover', 20, 5, 30),
  ('uin-sukarame', 'caramel-dulce', 13, 5, 30),
  ('uin-sukarame', 'classic-tiramisu', 5, 5, 30),
  ('uin-sukarame', 'tiramisu-glaze', 9, 5, 30),
  ('uin-sukarame', 'oreo', 16, 5, 30),
  ('uin-sukarame', 'matcha-greentea', 3, 5, 30),
  -- Korpri (KPR)
  ('korpri', 'lotus-biscoff', 1, 5, 25),
  ('korpri', 'dark-choco', 7, 5, 25),
  ('korpri', 'choco-cheese', 4, 5, 25),
  ('korpri', 'choco-crunchy', 1, 5, 25),
  ('korpri', 'strawberry-cheese', 8, 5, 25),
  ('korpri', 'strawberry-sweet', 9, 5, 25),
  ('korpri', 'cheese-lover', 11, 5, 25),
  ('korpri', 'caramel-dulce', 6, 5, 25),
  ('korpri', 'classic-tiramisu', 0, 5, 25),
  ('korpri', 'tiramisu-glaze', 5, 5, 25),
  ('korpri', 'oreo', 10, 5, 25),
  ('korpri', 'matcha-greentea', 0, 5, 25),
  -- Navara (NVR)
  ('navara', 'lotus-biscoff', 12, 5, 30),
  ('navara', 'dark-choco', 20, 5, 30),
  ('navara', 'choco-cheese', 16, 5, 30),
  ('navara', 'choco-crunchy', 8, 5, 30),
  ('navara', 'strawberry-cheese', 15, 5, 30),
  ('navara', 'strawberry-sweet', 17, 5, 30),
  ('navara', 'cheese-lover', 24, 5, 30),
  ('navara', 'caramel-dulce', 18, 5, 30),
  ('navara', 'classic-tiramisu', 7, 5, 30),
  ('navara', 'tiramisu-glaze', 14, 5, 30),
  ('navara', 'oreo', 21, 5, 30),
  ('navara', 'matcha-greentea', 6, 5, 30)
ON CONFLICT (outlet_id, product_id) DO NOTHING;

-- =============================================================================
-- SEED DATA AWAL: SAMPLE ORDERS & ORDER ITEMS
-- =============================================================================
INSERT INTO orders (
  id, order_code, outlet_id, outlet_name, customer_name, customer_phone,
  delivery_mode, address, notes, total_qty, total_amount, total_price,
  payment_method, payment_status, items, status, read_by_outlet, created_at_label
)
VALUES
  (
    'CH-KDT-8921', 'CH-KDT-8921', 'kedaton', 'Outlet Kedaton',
    'Anisa Rahma', '0812-7890-4321', 'delivery',
    'Jl. ZA. Pagar Alam No. 12 (Samping Eiger), Kedaton',
    'Mohon cantumkan lilin ulang tahun 1 biji ya min',
    3, 75000, 75000, 'QRIS', 'Lunas',
    '[{"productId":"lotus-biscoff","productName":"Lotus Biscoff","qty":2,"price":25000,"subtotal":50000},{"productId":"choco-cheese","productName":"Choco Cheese","qty":1,"price":25000,"subtotal":25000}]'::jsonb,
    'PENDING_VERIFICATION', FALSE, 'Hari ini (14:32 WIB)'
  ),
  (
    'CH-PHM-8919', 'CH-PHM-8919', 'pahoman', 'Outlet Pahoman',
    'Dimas Prasetyo', '0853-1122-3344', 'takeaway',
    NULL, 'Diambil jam 16.00 WIB pas pulang kantor',
    2, 50000, 50000, 'Transfer BCA', 'Lunas',
    '[{"productId":"dark-choco","productName":"Dark Choco","qty":1,"price":25000,"subtotal":25000},{"productId":"strawberry-cheese","productName":"Strawberry Cheese","qty":1,"price":25000,"subtotal":25000}]'::jsonb,
    'PENDING_VERIFICATION', TRUE, 'Hari ini (14:17 WIB)'
  ),
  (
    'CH-UIN-8915', 'CH-UIN-8915', 'uin-sukarame', 'Outlet UIN Sukarame',
    'Siti Mahasiswa UIN', '0896-9876-5432', 'takeaway',
    NULL, 'Titip di kasir ya mba',
    1, 25000, 25000, 'Tunai', 'Bayar di Tempat',
    '[{"productId":"matcha-greentea","productName":"Matcha Greentea","qty":1,"price":25000,"subtotal":25000}]'::jsonb,
    'PENDING_VERIFICATION', TRUE, 'Hari ini (13:57 WIB)'
  )
ON CONFLICT (order_code) DO NOTHING;

INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
SELECT 'CH-KDT-8921', 'lotus-biscoff', 'Lotus Biscoff', 2, 25000, 50000
WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'CH-KDT-8921' AND product_id = 'lotus-biscoff');

INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
SELECT 'CH-KDT-8921', 'choco-cheese', 'Choco Cheese', 1, 25000, 25000
WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'CH-KDT-8921' AND product_id = 'choco-cheese');

INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
SELECT 'CH-PHM-8919', 'dark-choco', 'Dark Choco', 1, 25000, 25000
WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'CH-PHM-8919' AND product_id = 'dark-choco');

INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
SELECT 'CH-PHM-8919', 'strawberry-cheese', 'Strawberry Cheese', 1, 25000, 25000
WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'CH-PHM-8919' AND product_id = 'strawberry-cheese');

INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
SELECT 'CH-UIN-8915', 'matcha-greentea', 'Matcha Greentea', 1, 25000, 25000
WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = 'CH-UIN-8915' AND product_id = 'matcha-greentea');

COMMIT;
