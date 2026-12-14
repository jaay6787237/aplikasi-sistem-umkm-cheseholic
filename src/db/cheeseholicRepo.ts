import { and, desc, eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  dispatchLogs,
  inventoryItems,
  orderItems,
  orders,
  outletInventory,
  outlets,
  products,
  stockLogs,
  users,
} from './schema.ts';
import { CHEESEHOLIC_OUTLETS, CHEESEHOLIC_PRODUCTS } from '../data/cheeseholicData.ts';
import { INITIAL_DISPATCH_LOGS, INITIAL_OUTLET_STOCKS } from '../data/initialInventory.ts';
import {
  type DirectOrder,
  type OrderStatus,
  type StockLogEntry,
  type StockLogReason,
  INITIAL_DIRECT_ORDERS,
  generateBranchOrderCode,
  getBranchCode,
  isOrderCancelled,
  isOrderCompleted,
} from '../utils/orderManager.ts';
import {
  type DispatchStatus,
  type StockDispatchLog,
  type VariantStock,
} from '../utils/inventoryManager.ts';
import { BRANCH_OPTIONS, matchesBranch, normalizeBranchId } from '../utils/branchFilter.ts';
import {
  STAFF_ACCOUNTS,
  type StaffAccountRecord,
  constantTimeMatchStrings,
  mapDbRoleToStaffRole,
  verifyPasswordAgainstHash,
} from '../server/staffAuth.ts';
import {
  type OrderVerificationResult,
  evaluateOrderVerificationState,
  normalizeOrderCodeInput,
} from '../utils/orderVerification.ts';

let seedPromise: Promise<void> | null = null;

function resolveProductMeta(productName: string, productId?: string): { id: string; name: string } {
  const byId = productId ? CHEESEHOLIC_PRODUCTS.find((p) => p.id === productId) : undefined;
  if (byId) return { id: byId.id, name: byId.name };

  const normalized = productName.trim().toLowerCase();
  const byName = CHEESEHOLIC_PRODUCTS.find(
    (p) => p.name.toLowerCase() === normalized || normalized.includes(p.name.toLowerCase())
  );
  if (byName) return { id: byName.id, name: byName.name };

  return {
    id: normalized.replace(/\s+/g, '-'),
    name: productName,
  };
}

function mapPgOrderRow(row: typeof orders.$inferSelect, verifierName?: string | null): DirectOrder {
  const orderCode = row.orderCode || row.id;
  return {
    id: row.id,
    orderCode,
    createdAt: row.createdAtLabel,
    createdAtIso: row.createdAt ? row.createdAt.toISOString() : undefined,
    outletId: normalizeBranchId(row.outletId),
    outletName: row.outletName,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    deliveryMode: row.deliveryMode as DirectOrder['deliveryMode'],
    address: row.address ?? undefined,
    notes: row.notes ?? undefined,
    paymentMethod: row.paymentMethod as DirectOrder['paymentMethod'],
    paymentStatus: row.paymentStatus as DirectOrder['paymentStatus'],
    items: Array.isArray(row.items) ? row.items : [],
    totalQty: row.totalQty,
    totalPrice: row.totalAmount ?? row.totalPrice,
    status: row.status as OrderStatus,
    readByOutlet: row.readByOutlet,
    verifiedBy: row.verifiedBy ?? null,
    verifiedByName: verifierName ?? null,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
  };
}

async function ensureSchemaStatements(): Promise<void> {
  const client = await pool.connect();
  try {
    const schemaCheck = await client.query<{ cnt: string }>(`
      SELECT COUNT(DISTINCT table_name)::text AS cnt
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'outlets' AND column_name = 'branch_code')
          OR (table_name = 'users' AND column_name = 'username')
          OR (table_name = 'orders' AND column_name = 'order_code')
          OR (table_name = 'outlet_inventory' AND column_name = 'stock_qty')
          OR (table_name = 'order_items' AND column_name = 'unit_price')
          OR (table_name = 'stock_logs' AND column_name = 'change_amount')
          OR (table_name = 'products' AND column_name = 'is_available')
        )
    `);
    if (Number(schemaCheck.rows[0]?.cnt ?? 0) >= 7) {
      return;
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS outlets (
        id TEXT PRIMARY KEY,
        branch_code VARCHAR(10),
        name TEXT NOT NULL,
        short_name TEXT NOT NULL DEFAULT '',
        hours TEXT NOT NULL DEFAULT '08.00 – 22.00 WIB',
        location TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE outlets ADD COLUMN IF NOT EXISTS branch_code VARCHAR(10);
      ALTER TABLE outlets ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        uid TEXT UNIQUE,
        email TEXT,
        username VARCHAR(100) UNIQUE,
        name TEXT,
        password_hash TEXT,
        role VARCHAR(30),
        outlet_id TEXT REFERENCES outlets(id) ON DELETE SET NULL,
        badge_color TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS outlet_id TEXT REFERENCES outlets(id) ON DELETE SET NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS badge_color TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_unique ON users(username) WHERE username IS NOT NULL;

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

      CREATE TABLE IF NOT EXISTS outlet_inventory (
        id SERIAL PRIMARY KEY,
        outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        stock_qty INTEGER NOT NULL DEFAULT 0,
        min_stock_threshold INTEGER NOT NULL DEFAULT 5,
        max_capacity INTEGER NOT NULL DEFAULT 30,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (outlet_id, product_id)
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_code VARCHAR(32),
        created_at_label TEXT NOT NULL DEFAULT '',
        outlet_id TEXT NOT NULL REFERENCES outlets(id),
        outlet_name TEXT NOT NULL DEFAULT '',
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        delivery_mode TEXT NOT NULL DEFAULT 'takeaway',
        address TEXT,
        notes TEXT,
        payment_method TEXT NOT NULL DEFAULT 'QRIS',
        payment_status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi',
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_qty INTEGER NOT NULL DEFAULT 0,
        total_amount INTEGER,
        total_price INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
        read_by_outlet BOOLEAN NOT NULL DEFAULT FALSE,
        verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        verified_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_code VARCHAR(32);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS total_amount INTEGER;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      UPDATE orders SET order_code = id WHERE order_code IS NULL;
      UPDATE orders SET total_amount = total_price WHERE total_amount IS NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_outlets_branch_code_unique ON outlets(branch_code) WHERE branch_code IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_code_unique ON orders(order_code) WHERE order_code IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_orders_code_outlet ON orders(order_code, outlet_id);

      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id),
        product_name TEXT NOT NULL DEFAULT '',
        quantity INTEGER NOT NULL,
        unit_price INTEGER NOT NULL DEFAULT 25000,
        subtotal INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

      CREATE TABLE IF NOT EXISTS stock_logs (
        id SERIAL PRIMARY KEY,
        outlet_id TEXT NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
        change_amount INTEGER NOT NULL,
        reason VARCHAR(32) NOT NULL,
        note TEXT,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_stock_logs_outlet_created ON stock_logs(outlet_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS inventory_items (
        id TEXT PRIMARY KEY,
        outlet_id TEXT NOT NULL REFERENCES outlets(id),
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        stock INTEGER NOT NULL,
        min_stock INTEGER NOT NULL,
        max_stock INTEGER NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS dispatch_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        from_outlet_or_kitchen TEXT NOT NULL,
        target_outlet_id TEXT NOT NULL REFERENCES outlets(id),
        target_outlet_name TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        courier_name TEXT NOT NULL,
        courier_phone TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        notes TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
  } finally {
    client.release();
  }
}

export async function ensureInitialSeedInPg(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        await ensureSchemaStatements();

        // 1. Seed 5 outlets with branch_code (KDT, PHM, UIN, KPR, NVR)
        for (const outlet of CHEESEHOLIC_OUTLETS) {
          const branchMeta = BRANCH_OPTIONS.find((b) => b.id === outlet.id);
          const branchCode = getBranchCode(outlet.id);
          await db
            .insert(outlets)
            .values({
              id: outlet.id,
              branchCode,
              name: outlet.name,
              shortName: branchMeta?.shortName || outlet.name.replace('Outlet ', ''),
              hours: outlet.hours,
              location: outlet.location,
              address: outlet.address,
              phone: outlet.phoneDisplay,
              isActive: true,
            })
            .onConflictDoUpdate({
              target: outlets.id,
              set: {
                branchCode,
                name: outlet.name,
                shortName: branchMeta?.shortName || outlet.name.replace('Outlet ', ''),
                isActive: true,
              },
            });
        }

        // 2. Seed demo staff & admin users into users table
        for (const acc of STAFF_ACCOUNTS) {
          const dbRole =
            acc.role === 'admin'
              ? 'admin_pusat'
              : acc.role === 'kitchen'
              ? 'dapur_pusat'
              : 'pegawai_outlet';

          await db
            .insert(users)
            .values({
              uid: acc.id,
              email: `${acc.username}@cheeseholic.id`,
              username: acc.username,
              name: acc.name,
              passwordHash: acc.passwordHash,
              role: dbRole,
              outletId: acc.outletId ?? null,
              badgeColor: acc.badgeColor,
            })
            .onConflictDoUpdate({
              target: users.uid,
              set: {
                username: acc.username,
                name: acc.name,
                passwordHash: acc.passwordHash,
                role: dbRole,
                outletId: acc.outletId ?? null,
                badgeColor: acc.badgeColor,
              },
            });
        }

        // 3. Seed 12 products (Rp 25.000)
        for (const p of CHEESEHOLIC_PRODUCTS) {
          await db
            .insert(products)
            .values({
              id: p.id,
              name: p.name,
              category: p.category,
              price: p.price,
              imageUrl: p.image,
              subtitle: p.subtitle,
              description: p.description,
              isAvailable: true,
            })
            .onConflictDoNothing();
        }

        // 4. Seed outlet_inventory (syncing from legacy inventory_items if populated first, else INITIAL_OUTLET_STOCKS)
        const existingOutletInv = await db
          .select({ id: outletInventory.id })
          .from(outletInventory)
          .limit(1);

        if (existingOutletInv.length === 0) {
          const legacyInv = await db.select().from(inventoryItems);
          if (legacyInv.length > 0) {
            for (const row of legacyInv) {
              const normOutlet = normalizeBranchId(row.outletId);
              const prodMeta = resolveProductMeta(row.productName, row.productId);
              await db
                .insert(outletInventory)
                .values({
                  outletId: normOutlet,
                  productId: prodMeta.id,
                  stockQty: Math.max(0, row.stock),
                  minStockThreshold: row.minStock,
                  maxCapacity: row.maxStock,
                })
                .onConflictDoNothing();
            }
          } else {
            for (const [outletId, variants] of Object.entries(INITIAL_OUTLET_STOCKS)) {
              const normalizedOutletId = normalizeBranchId(outletId);
              for (const variant of Object.values(variants)) {
                const productMeta = resolveProductMeta(variant.productId, variant.productId);
                await db
                  .insert(outletInventory)
                  .values({
                    outletId: normalizedOutletId,
                    productId: productMeta.id,
                    stockQty: variant.stock,
                    minStockThreshold: variant.minAlertThreshold,
                    maxCapacity: variant.maxCapacity,
                  })
                  .onConflictDoNothing();

                await db
                  .insert(inventoryItems)
                  .values({
                    id: `${normalizedOutletId}:${variant.productId}`,
                    outletId: normalizedOutletId,
                    productId: variant.productId,
                    productName: productMeta.name,
                    stock: variant.stock,
                    minStock: variant.minAlertThreshold,
                    maxStock: variant.maxCapacity,
                  })
                  .onConflictDoNothing();
              }
            }
          }
        }

        // 5. Seed initial orders & order_items if orders empty
        const existingOrders = await db.select({ id: orders.id }).from(orders).limit(1);
        if (existingOrders.length === 0) {
          for (const order of INITIAL_DIRECT_ORDERS) {
            const normalizedOutletId = normalizeBranchId(order.outletId);
            const orderCode = order.orderCode || order.id;
            await db
              .insert(orders)
              .values({
                id: order.id,
                orderCode,
                createdAtLabel: order.createdAt,
                outletId: normalizedOutletId,
                outletName: order.outletName,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                deliveryMode: order.deliveryMode,
                address: order.address ?? null,
                notes: order.notes ?? null,
                paymentMethod: order.paymentMethod,
                paymentStatus: order.paymentStatus,
                items: order.items,
                totalQty: order.totalQty,
                totalAmount: order.totalPrice,
                totalPrice: order.totalPrice,
                status: order.status,
                readByOutlet: order.readByOutlet,
                verifiedAt: order.verifiedAt ? new Date(order.verifiedAt) : null,
              })
              .onConflictDoNothing();

            for (const it of order.items) {
              await db.insert(orderItems).values({
                orderId: order.id,
                productId: it.productId,
                productName: it.productName,
                quantity: it.qty,
                unitPrice: it.price,
                subtotal: it.subtotal,
              });
            }
          }
        }

        // 6. Seed dispatch logs if empty
        const existingDispatches = await db
          .select({ id: dispatchLogs.id })
          .from(dispatchLogs)
          .limit(1);

        if (existingDispatches.length === 0) {
          for (const log of INITIAL_DISPATCH_LOGS) {
            const normalizedTargetId = normalizeBranchId(log.targetOutletId);
            const productMeta = resolveProductMeta(log.productName);
            await db
              .insert(dispatchLogs)
              .values({
                id: log.id,
                timestamp: log.timestamp,
                fromOutletOrKitchen: log.fromOutletOrKitchen,
                targetOutletId: normalizedTargetId,
                targetOutletName: log.targetOutletName,
                productId: productMeta.id,
                productName: log.productName,
                quantity: log.quantity,
                courierName: log.courierName,
                courierPhone: log.courierPhone || '',
                status: log.status,
                notes: log.notes ?? null,
              })
              .onConflictDoNothing();
          }
        }
      } catch (err) {
        seedPromise = null;
        throw err;
      }
    })();
  }
  return seedPromise;
}

export async function authenticateStaffFromPg(
  rawUsername: string,
  rawPassword: string
): Promise<StaffAccountRecord | null> {
  await ensureInitialSeedInPg();
  const username = rawUsername.trim().toLowerCase();
  if (!username || !rawPassword) return null;

  const rows = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  const row = rows[0];
  if (!row || !row.passwordHash || !row.username) return null;

  const fallbackMeta = STAFF_ACCOUNTS.find((a) => a.username.toLowerCase() === username);
  const envOverride = fallbackMeta ? process.env[fallbackMeta.envPasswordKey]?.trim() : undefined;

  const passwordMatches = envOverride
    ? constantTimeMatchStrings(rawPassword, envOverride)
    : verifyPasswordAgainstHash(rawPassword, row.passwordHash);

  if (!passwordMatches) return null;

  return {
    id: row.uid || `user-${row.id}`,
    dbUserId: row.id,
    username: row.username,
    name: row.name || row.username,
    role: mapDbRoleToStaffRole(row.role),
    outletId: row.outletId ? normalizeBranchId(row.outletId) : undefined,
    badgeColor: row.badgeColor || fallbackMeta?.badgeColor || 'bg-[#311309] text-white',
    locationDesc: fallbackMeta?.locationDesc || '',
    envPasswordKey: fallbackMeta?.envPasswordKey || '',
    passwordHash: row.passwordHash,
  };
}

export async function getInventoryMapFromPg(): Promise<
  Record<string, Record<string, VariantStock>>
> {
  try {
    await ensureInitialSeedInPg();
    const rows = await db.select().from(outletInventory);
    const map: Record<string, Record<string, VariantStock>> = {};

    for (const row of rows) {
      const normalizedOutlet = normalizeBranchId(row.outletId);
      if (!map[normalizedOutlet]) {
        map[normalizedOutlet] = {};
      }
      map[normalizedOutlet][row.productId] = {
        productId: row.productId,
        stock: row.stockQty,
        minAlertThreshold: row.minStockThreshold,
        maxCapacity: row.maxCapacity,
      };
    }

    return map;
  } catch (error) {
    console.error('Database inventory read failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getStockLogsFromPg(outletId?: string): Promise<StockLogEntry[]> {
  await ensureInitialSeedInPg();
  const normalized = outletId ? normalizeBranchId(outletId) : null;

  const client = await pool.connect();
  try {
    const queryResult = normalized
      ? await client.query(
          `SELECT sl.id, sl.outlet_id, sl.product_id, p.name AS product_name,
                  sl.order_id, sl.change_amount, sl.reason, sl.note,
                  u.name AS created_by_name, sl.created_at
           FROM stock_logs sl
           LEFT JOIN products p ON p.id = sl.product_id
           LEFT JOIN users u ON u.id = sl.created_by
           WHERE sl.outlet_id = $1
           ORDER BY sl.created_at DESC
           LIMIT 100`,
          [normalized]
        )
      : await client.query(
          `SELECT sl.id, sl.outlet_id, sl.product_id, p.name AS product_name,
                  sl.order_id, sl.change_amount, sl.reason, sl.note,
                  u.name AS created_by_name, sl.created_at
           FROM stock_logs sl
           LEFT JOIN products p ON p.id = sl.product_id
           LEFT JOIN users u ON u.id = sl.created_by
           ORDER BY sl.created_at DESC
           LIMIT 100`
        );

    return queryResult.rows.map((r) => ({
      id: r.id,
      outletId: normalizeBranchId(String(r.outlet_id)),
      productId: String(r.product_id),
      productName: r.product_name ? String(r.product_name) : undefined,
      orderId: r.order_id ? String(r.order_id) : null,
      changeAmount: Number(r.change_amount),
      reason: String(r.reason) as StockLogReason,
      note: r.note ? String(r.note) : null,
      createdByName: r.created_by_name ? String(r.created_by_name) : null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  } finally {
    client.release();
  }
}

export async function getFullStateFromPg(): Promise<{
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  dispatchLogs: StockDispatchLog[];
  stockLogs: StockLogEntry[];
  lastUpdated: string;
  version: number;
}> {
  try {
    await ensureInitialSeedInPg();

    const [orderRows, userRows, invMap, dispatchRows, recentStockLogs] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.updatedAt)),
      db.select({ id: users.id, name: users.name }).from(users),
      getInventoryMapFromPg(),
      db.select().from(dispatchLogs).orderBy(desc(dispatchLogs.updatedAt)),
      getStockLogsFromPg(),
    ]);

    const userNameMap = new Map<number, string>();
    for (const u of userRows) {
      if (u.name) userNameMap.set(u.id, u.name);
    }

    const mappedOrders: DirectOrder[] = orderRows.map((row) =>
      mapPgOrderRow(row, row.verifiedBy ? userNameMap.get(row.verifiedBy) ?? null : null)
    );

    const mappedDispatches: StockDispatchLog[] = dispatchRows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      fromOutletOrKitchen: row.fromOutletOrKitchen,
      targetOutletId: normalizeBranchId(row.targetOutletId),
      targetOutletName: row.targetOutletName,
      productName: row.productName,
      quantity: row.quantity,
      courierName: row.courierName,
      courierPhone: row.courierPhone,
      status: row.status as DispatchStatus,
      notes: row.notes ?? undefined,
    }));

    return {
      orders: mappedOrders,
      inventory: invMap,
      dispatchLogs: mappedDispatches,
      stockLogs: recentStockLogs,
      lastUpdated: new Date().toISOString(),
      version: mappedOrders.length + mappedDispatches.length + recentStockLogs.length + 1,
    };
  } catch (error) {
    console.error('Database sync failed:', error);
    throw new Error('Database sync failed. Please try again later.', { cause: error });
  }
}

export class OrderStockConflictError extends Error {
  statusCode = 409;
}

/**
 * Saves customer checkout order in Neon/PostgreSQL with status = 'PENDING_VERIFICATION'
 * and branch-encoded unique order_code (e.g. CH-UIN-7391).
 * Stock is NOT deducted here; it is deducted atomically upon outlet staff verification.
 */
export async function createOrderInPg(
  newOrder: DirectOrder
): Promise<{ order: DirectOrder; inventory: Record<string, Record<string, VariantStock>> }> {
  await ensureInitialSeedInPg();
  const normalizedOutletId = normalizeBranchId(newOrder.outletId);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Validate live branch stock availability before accepting checkout
    for (const item of newOrder.items) {
      const invRes = await client.query(
        `SELECT stock_qty FROM outlet_inventory
         WHERE outlet_id = $1 AND product_id = $2
         LIMIT 1`,
        [normalizedOutletId, item.productId]
      );
      if (invRes.rows[0]) {
        const available = Number(invRes.rows[0].stock_qty);
        if (available < item.qty) {
          throw new OrderStockConflictError(
            `Stok ${item.productName} di cabang ini tersisa ${available} box (diminta ${item.qty} box).`
          );
        }
      }
    }

    // Generate or enforce unique branch-encoded order code
    const branchCode = getBranchCode(normalizedOutletId);
    let candidateCode = (newOrder.orderCode || newOrder.id || '').trim().toUpperCase();
    if (!candidateCode || !candidateCode.startsWith(`CH-${branchCode}-`)) {
      candidateCode = generateBranchOrderCode(normalizedOutletId);
    }

    // Ensure uniqueness against existing orders
    for (let attempt = 0; attempt < 5; attempt++) {
      const dupCheck = await client.query(
        `SELECT 1 FROM orders WHERE order_code = $1 OR id = $1 LIMIT 1`,
        [candidateCode]
      );
      if (dupCheck.rowCount === 0) break;
      candidateCode = generateBranchOrderCode(normalizedOutletId);
    }

    const totalAmount = newOrder.totalPrice || newOrder.items.reduce((s, it) => s + it.subtotal, 0);
    const createdStatus: OrderStatus = 'PENDING_VERIFICATION';
    const createdAtLabel =
      newOrder.createdAt ||
      `Hari ini (${new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      })} WIB)`;

    await client.query(
      `INSERT INTO orders (
        id, order_code, created_at_label, outlet_id, outlet_name,
        customer_name, customer_phone, delivery_mode, address, notes,
        payment_method, payment_status, items, total_qty, total_amount, total_price,
        status, read_by_outlet, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10,
        $11, $12, $13::jsonb, $14, $15, $16,
        $17, $18, NOW(), NOW()
      )`,
      [
        candidateCode,
        candidateCode,
        createdAtLabel,
        normalizedOutletId,
        newOrder.outletName,
        newOrder.customerName,
        newOrder.customerPhone,
        newOrder.deliveryMode || 'takeaway',
        newOrder.address ?? null,
        newOrder.notes ?? null,
        newOrder.paymentMethod || 'QRIS',
        newOrder.paymentStatus || 'Menunggu Verifikasi',
        JSON.stringify(newOrder.items),
        newOrder.totalQty,
        totalAmount,
        totalAmount,
        createdStatus,
        false,
      ]
    );

    for (const item of newOrder.items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          candidateCode,
          item.productId,
          item.productName,
          item.qty,
          item.price || 25000,
          item.subtotal || item.qty * (item.price || 25000),
        ]
      );
    }

    await client.query('COMMIT');

    const inventory = await getInventoryMapFromPg();
    return {
      order: {
        ...newOrder,
        id: candidateCode,
        orderCode: candidateCode,
        outletId: normalizedOutletId,
        totalPrice: totalAmount,
        status: createdStatus,
        createdAt: createdAtLabel,
        createdAtIso: new Date().toISOString(),
      },
      inventory,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error instanceof OrderStockConflictError) {
      throw error;
    }
    console.error('Database order creation failed:', error);
    throw new Error('Failed to persist order. Please try again later.', { cause: error });
  } finally {
    client.release();
  }
}

/**
 * Fast Code Lookup (GET /api/orders/verify?code=...) with strict Branch-Scoped isolation.
 */
export async function lookupOrderVerificationInPg(
  rawCode: string,
  activeOutletId: string
): Promise<OrderVerificationResult> {
  await ensureInitialSeedInPg();
  const normalizedCode = normalizeOrderCodeInput(rawCode);
  const client = await pool.connect();

  try {
    const outletRowsRes = await client.query(`SELECT id, name FROM outlets`);
    const outletNameMap: Record<string, string> = {};
    for (const row of outletRowsRes.rows) {
      outletNameMap[normalizeBranchId(String(row.id))] = String(row.name);
    }

    if (!normalizedCode) {
      return evaluateOrderVerificationState({
        rawCode: '',
        activeOutletId,
        order: null,
        outletNameMap,
      });
    }

    const res = await client.query(
      `SELECT o.*, u.name AS verified_by_name
       FROM orders o
       LEFT JOIN users u ON u.id = o.verified_by
       WHERE UPPER(COALESCE(o.order_code, o.id)) = $1
       LIMIT 1`,
      [normalizedCode]
    );

    const row = res.rows[0];
    if (!row) {
      return evaluateOrderVerificationState({
        rawCode: normalizedCode,
        activeOutletId,
        order: null,
        outletNameMap,
      });
    }

    const mappedOrder: DirectOrder = {
      id: String(row.id),
      orderCode: String(row.order_code || row.id),
      createdAt: String(row.created_at_label || ''),
      createdAtIso:
        row.created_at instanceof Date ? row.created_at.toISOString() : undefined,
      outletId: normalizeBranchId(String(row.outlet_id)),
      outletName: String(row.outlet_name || outletNameMap[normalizeBranchId(String(row.outlet_id))] || ''),
      customerName: String(row.customer_name),
      customerPhone: String(row.customer_phone),
      deliveryMode: row.delivery_mode as DirectOrder['deliveryMode'],
      address: row.address ?? undefined,
      notes: row.notes ?? undefined,
      paymentMethod: row.payment_method as DirectOrder['paymentMethod'],
      paymentStatus: row.payment_status as DirectOrder['paymentStatus'],
      items: Array.isArray(row.items) ? row.items : [],
      totalQty: Number(row.total_qty),
      totalPrice: Number(row.total_amount ?? row.total_price),
      status: row.status as OrderStatus,
      readByOutlet: Boolean(row.read_by_outlet),
      verifiedBy: row.verified_by ?? null,
      verifiedByName: row.verified_by_name ? String(row.verified_by_name) : null,
      verifiedAt: row.verified_at instanceof Date ? row.verified_at.toISOString() : null,
    };

    return evaluateOrderVerificationState({
      rawCode: normalizedCode,
      activeOutletId,
      order: mappedOrder,
      outletNameMap,
    });
  } finally {
    client.release();
  }
}

/**
 * Atomic Database Transaction (BEGIN ... COMMIT) when outlet staff clicks
 * "Verifikasi & Selesaikan Pesanan":
 *   1. Locks order row (SELECT ... FOR UPDATE), validates branch + PENDING_VERIFICATION
 *   2. Updates orders.status = 'COMPLETED', verified_by, verified_at = NOW()
 *   3. Deducts outlet_inventory.stock_qty (and syncs inventory_items)
 *   4. Records audit trail in stock_logs (reason = 'ORDER_VERIFIED')
 */
export async function completeOrderVerificationInPg(params: {
  rawCode: string;
  activeOutletId: string;
  staffDbUserId?: number;
  staffUid?: string;
  staffUsername?: string;
  staffName: string;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  message: string;
  verification?: OrderVerificationResult;
  order?: DirectOrder;
  inventory?: Record<string, Record<string, VariantStock>>;
  stockLogs?: StockLogEntry[];
}> {
  await ensureInitialSeedInPg();
  const normalizedCode = normalizeOrderCodeInput(params.rawCode);
  const activeOutletId = normalizeBranchId(params.activeOutletId);

  if (!normalizedCode) {
    return {
      ok: false,
      httpStatus: 400,
      message: 'Kode pesanan wajib diisi.',
    };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const outletRowsRes = await client.query(`SELECT id, name FROM outlets`);
    const outletNameMap: Record<string, string> = {};
    for (const row of outletRowsRes.rows) {
      outletNameMap[normalizeBranchId(String(row.id))] = String(row.name);
    }

    const orderRes = await client.query(
      `SELECT * FROM orders
       WHERE UPPER(COALESCE(order_code, id)) = $1
       FOR UPDATE`,
      [normalizedCode]
    );

    const row = orderRes.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      const notFoundEval = evaluateOrderVerificationState({
        rawCode: normalizedCode,
        activeOutletId,
        order: null,
        outletNameMap,
      });
      return {
        ok: false,
        httpStatus: 404,
        message: notFoundEval.message,
        verification: notFoundEval,
      };
    }

    let verifierName: string | null = null;
    if (row.verified_by) {
      const uRes = await client.query(`SELECT name FROM users WHERE id = $1 LIMIT 1`, [
        row.verified_by,
      ]);
      verifierName = uRes.rows[0]?.name ?? null;
    }

    const mappedExisting: DirectOrder = {
      id: String(row.id),
      orderCode: String(row.order_code || row.id),
      createdAt: String(row.created_at_label || ''),
      createdAtIso: row.created_at instanceof Date ? row.created_at.toISOString() : undefined,
      outletId: normalizeBranchId(String(row.outlet_id)),
      outletName: String(row.outlet_name || outletNameMap[normalizeBranchId(String(row.outlet_id))] || ''),
      customerName: String(row.customer_name),
      customerPhone: String(row.customer_phone),
      deliveryMode: row.delivery_mode as DirectOrder['deliveryMode'],
      address: row.address ?? undefined,
      notes: row.notes ?? undefined,
      paymentMethod: row.payment_method as DirectOrder['paymentMethod'],
      paymentStatus: row.payment_status as DirectOrder['paymentStatus'],
      items: Array.isArray(row.items) ? row.items : [],
      totalQty: Number(row.total_qty),
      totalPrice: Number(row.total_amount ?? row.total_price),
      status: row.status as OrderStatus,
      readByOutlet: Boolean(row.read_by_outlet),
      verifiedBy: row.verified_by ?? null,
      verifiedByName: verifierName,
      verifiedAt: row.verified_at instanceof Date ? row.verified_at.toISOString() : null,
    };

    const evaluation = evaluateOrderVerificationState({
      rawCode: normalizedCode,
      activeOutletId,
      order: mappedExisting,
      outletNameMap,
    });

    if (evaluation.state === 'WRONG_BRANCH') {
      await client.query('ROLLBACK');
      return {
        ok: false,
        httpStatus: 403,
        message: evaluation.message,
        verification: evaluation,
      };
    }

    if (evaluation.state !== 'VALID_PENDING') {
      await client.query('ROLLBACK');
      return {
        ok: false,
        httpStatus: 409,
        message: evaluation.message,
        verification: evaluation,
      };
    }

    // Resolve integer users.id for verified_by FK
    let staffUserId = params.staffDbUserId ?? null;
    if (!staffUserId && (params.staffUid || params.staffUsername)) {
      const staffLookup = await client.query(
        `SELECT id FROM users WHERE uid = $1 OR LOWER(username) = LOWER($2) LIMIT 1`,
        [params.staffUid || '', params.staffUsername || '']
      );
      if (staffLookup.rows[0]) {
        staffUserId = Number(staffLookup.rows[0].id);
      }
    }

    // Load items from order_items table (or fallback to JSONB items)
    const itemsRes = await client.query(
      `SELECT product_id, product_name, quantity FROM order_items WHERE order_id = $1`,
      [row.id]
    );
    const itemsToDeduct =
      itemsRes.rows.length > 0
        ? itemsRes.rows.map((ir) => ({
            productId: String(ir.product_id),
            productName: String(ir.product_name || ir.product_id),
            quantity: Number(ir.quantity),
          }))
        : mappedExisting.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            quantity: it.qty,
          }));

    // Lock & deduct outlet_inventory rows + insert stock_logs
    for (const item of itemsToDeduct) {
      const invRes = await client.query(
        `SELECT id, stock_qty FROM outlet_inventory
         WHERE outlet_id = $1 AND product_id = $2
         FOR UPDATE`,
        [activeOutletId, item.productId]
      );

      if (!invRes.rows[0]) {
        await client.query(
          `INSERT INTO outlet_inventory (outlet_id, product_id, stock_qty, min_stock_threshold, max_capacity)
           VALUES ($1, $2, 0, 5, 30)
           ON CONFLICT (outlet_id, product_id) DO NOTHING`,
          [activeOutletId, item.productId]
        );
      }

      const lockedInv = invRes.rows[0]
        ? invRes.rows[0]
        : (
            await client.query(
              `SELECT id, stock_qty FROM outlet_inventory WHERE outlet_id = $1 AND product_id = $2 FOR UPDATE`,
              [activeOutletId, item.productId]
            )
          ).rows[0];

      const currentQty = Number(lockedInv?.stock_qty ?? 0);
      if (currentQty < item.quantity) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          httpStatus: 409,
          message: `Stok ${item.productName} di ${evaluation.activeBranchName} tidak mencukupi (tersisa ${currentQty} box, dibutuhkan ${item.quantity} box). Silakan restok terlebih dahulu.`,
        };
      }

      const nextQty = currentQty - item.quantity;
      await client.query(
        `UPDATE outlet_inventory SET stock_qty = $1, updated_at = NOW() WHERE id = $2`,
        [nextQty, lockedInv.id]
      );

      // Keep legacy inventory_items synchronized
      await client.query(
        `UPDATE inventory_items SET stock = $1, updated_at = NOW()
         WHERE outlet_id = $2 AND product_id = $3`,
        [nextQty, activeOutletId, item.productId]
      );

      await client.query(
        `INSERT INTO stock_logs (outlet_id, product_id, order_id, change_amount, reason, note, created_by, created_at)
         VALUES ($1, $2, $3, $4, 'ORDER_VERIFIED', $5, $6, NOW())`,
        [
          activeOutletId,
          item.productId,
          row.id,
          -item.quantity,
          `Verifikasi pesanan ${mappedExisting.orderCode || row.id}`,
          staffUserId,
        ]
      );
    }

    const updatedOrderRes = await client.query(
      `UPDATE orders
       SET status = 'COMPLETED',
           payment_status = CASE
             WHEN payment_method IN ('Tunai', 'Tunai di Outlet') THEN 'Lunas'
             ELSE payment_status
           END,
           read_by_outlet = TRUE,
           verified_by = $2,
           verified_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [row.id, staffUserId]
    );

    await client.query('COMMIT');

    const updatedRow = updatedOrderRes.rows[0];
    const verifiedOrder: DirectOrder = {
      ...mappedExisting,
      status: 'COMPLETED',
      paymentStatus: updatedRow.payment_status,
      readByOutlet: true,
      verifiedBy: updatedRow.verified_by ?? staffUserId,
      verifiedByName: params.staffName,
      verifiedAt:
        updatedRow.verified_at instanceof Date
          ? updatedRow.verified_at.toISOString()
          : new Date().toISOString(),
    };

    const [inventory, recentStockLogs] = await Promise.all([
      getInventoryMapFromPg(),
      getStockLogsFromPg(activeOutletId),
    ]);

    return {
      ok: true,
      httpStatus: 200,
      message: `Pesanan ${verifiedOrder.orderCode} berhasil diverifikasi & stok ${evaluation.activeBranchName} otomatis terpotong.`,
      order: verifiedOrder,
      inventory,
      stockLogs: recentStockLogs,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Atomic verification transaction failed:', error);
    return {
      ok: false,
      httpStatus: 500,
      message: 'Transaksi verifikasi pesanan gagal diproses. Silakan coba lagi.',
    };
  } finally {
    client.release();
  }
}

export async function updateOrderStatusInPg(
  orderId: string,
  status: OrderStatus,
  options?: {
    staffDbUserId?: number | null;
    staffName?: string;
  }
): Promise<DirectOrder | null> {
  await ensureInitialSeedInPg();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      `SELECT * FROM orders WHERE id = $1 OR UPPER(COALESCE(order_code, id)) = UPPER($1) FOR UPDATE`,
      [orderId]
    );
    const row = orderRes.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return null;
    }

    const wasFinished = isOrderCompleted(String(row.status)) || isOrderCancelled(String(row.status));
    const willComplete = isOrderCompleted(status);
    const normalizedOutletId = normalizeBranchId(String(row.outlet_id));

    if (!wasFinished && willComplete) {
      const itemsRes = await client.query(
        `SELECT product_id, product_name, quantity FROM order_items WHERE order_id = $1`,
        [row.id]
      );
      const rawJsonItems = Array.isArray(row.items) ? row.items : [];
      const itemsToDeduct =
        itemsRes.rows.length > 0
          ? itemsRes.rows.map((ir) => ({
              productId: String(ir.product_id),
              productName: String(ir.product_name || ir.product_id),
              quantity: Math.max(0, Number(ir.quantity) || 0),
            }))
          : rawJsonItems.map((it: { productId: string; productName?: string; qty: number }) => ({
              productId: String(it.productId),
              productName: String(it.productName || it.productId),
              quantity: Math.max(0, Number(it.qty) || 0),
            }));

      for (const item of itemsToDeduct) {
        if (item.quantity <= 0) continue;
        const invRes = await client.query(
          `SELECT id, stock_qty FROM outlet_inventory
           WHERE outlet_id = $1 AND product_id = $2
           FOR UPDATE`,
          [normalizedOutletId, item.productId]
        );
        if (!invRes.rows[0]) continue;

        const currentQty = Number(invRes.rows[0].stock_qty ?? 0);
        const deducted = Math.min(currentQty, item.quantity);
        const nextQty = Math.max(0, currentQty - deducted);

        await client.query(
          `UPDATE outlet_inventory SET stock_qty = $1, updated_at = NOW() WHERE id = $2`,
          [nextQty, invRes.rows[0].id]
        );
        await client.query(
          `UPDATE inventory_items SET stock = $1, updated_at = NOW()
           WHERE outlet_id = $2 AND product_id = $3`,
          [nextQty, normalizedOutletId, item.productId]
        );

        if (deducted > 0) {
          await client.query(
            `INSERT INTO stock_logs (outlet_id, product_id, order_id, change_amount, reason, note, created_by, created_at)
             VALUES ($1, $2, $3, $4, 'ORDER_VERIFIED', $5, $6, NOW())`,
            [
              normalizedOutletId,
              item.productId,
              row.id,
              -deducted,
              `Produksi KDS selesai (${row.order_code || row.id})`,
              options?.staffDbUserId ?? null,
            ]
          );
        }
      }

      const updatedRes = await client.query(
        `UPDATE orders
         SET status = $2,
             read_by_outlet = TRUE,
             payment_status = CASE
               WHEN payment_method IN ('Tunai', 'Tunai di Outlet') THEN 'Lunas'
               ELSE payment_status
             END,
             verified_by = COALESCE(verified_by, $3),
             verified_at = COALESCE(verified_at, NOW()),
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [row.id, status, options?.staffDbUserId ?? null]
      );
      await client.query('COMMIT');
      return mapPgOrderRow(updatedRes.rows[0], options?.staffName ?? null);
    }

    const updatedRes = await client.query(
      `UPDATE orders
       SET status = $2,
           read_by_outlet = CASE WHEN $2 IN ('Diproses', 'Siap', 'Selesai', 'COMPLETED') THEN TRUE ELSE read_by_outlet END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [row.id, status]
    );
    await client.query('COMMIT');
    return mapPgOrderRow(updatedRes.rows[0], options?.staffName ?? null);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Database order status update failed:', error);
    throw new Error('Failed to update order status. Please try again later.', { cause: error });
  } finally {
    client.release();
  }
}

export async function updateStockInPg(
  outletId: string,
  productId: string,
  stock: number,
  options?: {
    reason?: StockLogReason;
    note?: string;
    staffDbUserId?: number | null;
  }
): Promise<boolean> {
  await ensureInitialSeedInPg();
  const normalizedOutletId = normalizeBranchId(outletId);
  const clampedStock = Math.max(0, Math.floor(stock));
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const currentRes = await client.query(
      `SELECT id, stock_qty FROM outlet_inventory
       WHERE outlet_id = $1 AND product_id = $2
       FOR UPDATE`,
      [normalizedOutletId, productId]
    );

    if (!currentRes.rows[0]) {
      await client.query('ROLLBACK');
      return false;
    }

    const prevQty = Number(currentRes.rows[0].stock_qty);
    const delta = clampedStock - prevQty;

    await client.query(
      `UPDATE outlet_inventory SET stock_qty = $1, updated_at = NOW() WHERE id = $2`,
      [clampedStock, currentRes.rows[0].id]
    );

    await client.query(
      `UPDATE inventory_items SET stock = $1, updated_at = NOW()
       WHERE outlet_id = $2 AND product_id = $3`,
      [clampedStock, normalizedOutletId, productId]
    );

    if (delta !== 0) {
      const reason: StockLogReason =
        options?.reason || (delta > 0 ? 'RESTOCK' : 'ADJUSTMENT');
      await client.query(
        `INSERT INTO stock_logs (outlet_id, product_id, change_amount, reason, note, created_by, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [
          normalizedOutletId,
          productId,
          delta,
          reason,
          options?.note || `Penyesuaian stok menjadi ${clampedStock} box`,
          options?.staffDbUserId ?? null,
        ]
      );
    }

    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Database stock update failed:', error);
    throw new Error('Failed to update stock. Please try again later.', { cause: error });
  } finally {
    client.release();
  }
}

export async function restockOutletInPg(params: {
  outletId: string;
  productId: string;
  addQty: number;
  note?: string;
  staffDbUserId?: number | null;
}): Promise<{ ok: boolean; newStock?: number }> {
  await ensureInitialSeedInPg();
  const normalizedOutletId = normalizeBranchId(params.outletId);
  const qty = Math.max(0, Math.floor(params.addQty));
  if (qty <= 0) return { ok: false };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentRes = await client.query(
      `SELECT id, stock_qty FROM outlet_inventory
       WHERE outlet_id = $1 AND product_id = $2
       FOR UPDATE`,
      [normalizedOutletId, params.productId]
    );
    if (!currentRes.rows[0]) {
      await client.query('ROLLBACK');
      return { ok: false };
    }
    const nextQty = Number(currentRes.rows[0].stock_qty) + qty;
    await client.query(
      `UPDATE outlet_inventory SET stock_qty = $1, updated_at = NOW() WHERE id = $2`,
      [nextQty, currentRes.rows[0].id]
    );
    await client.query(
      `UPDATE inventory_items SET stock = $1, updated_at = NOW()
       WHERE outlet_id = $2 AND product_id = $3`,
      [nextQty, normalizedOutletId, params.productId]
    );
    await client.query(
      `INSERT INTO stock_logs (outlet_id, product_id, change_amount, reason, note, created_by, created_at)
       VALUES ($1, $2, $3, 'RESTOCK', $4, $5, NOW())`,
      [
        normalizedOutletId,
        params.productId,
        qty,
        params.note || `Restok +${qty} box oleh Admin Pusat`,
        params.staffDbUserId ?? null,
      ]
    );
    await client.query('COMMIT');
    return { ok: true, newStock: nextQty };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function createDispatchInPg(newLog: StockDispatchLog): Promise<StockDispatchLog> {
  try {
    await ensureInitialSeedInPg();
    const normalizedTargetId = normalizeBranchId(newLog.targetOutletId);
    const productMeta = resolveProductMeta(newLog.productName);

    await db.transaction(async (tx) => {
      await tx
        .insert(dispatchLogs)
        .values({
          id: newLog.id,
          timestamp: newLog.timestamp,
          fromOutletOrKitchen: newLog.fromOutletOrKitchen,
          targetOutletId: normalizedTargetId,
          targetOutletName: newLog.targetOutletName,
          productId: productMeta.id,
          productName: newLog.productName,
          quantity: newLog.quantity,
          courierName: newLog.courierName,
          courierPhone: newLog.courierPhone || '',
          status: newLog.status,
          notes: newLog.notes ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: dispatchLogs.id,
          set: { status: newLog.status, updatedAt: new Date() },
        });

      if (newLog.status === 'Selesai & Diterima') {
        const inv = await tx
          .select()
          .from(outletInventory)
          .where(
            and(
              eq(outletInventory.outletId, normalizedTargetId),
              eq(outletInventory.productId, productMeta.id)
            )
          )
          .limit(1);

        if (inv[0]) {
          const nextStock = inv[0].stockQty + newLog.quantity;
          await tx
            .update(outletInventory)
            .set({ stockQty: nextStock, updatedAt: new Date() })
            .where(eq(outletInventory.id, inv[0].id));
          await tx
            .update(inventoryItems)
            .set({ stock: nextStock, updatedAt: new Date() })
            .where(
              and(
                eq(inventoryItems.outletId, normalizedTargetId),
                eq(inventoryItems.productId, productMeta.id)
              )
            );
          await tx.insert(stockLogs).values({
            outletId: normalizedTargetId,
            productId: productMeta.id,
            changeAmount: newLog.quantity,
            reason: 'RESTOCK',
            note: `Penerimaan stok dapur ${newLog.id}`,
          });
        }
      }
    });

    return { ...newLog, targetOutletId: normalizedTargetId };
  } catch (error) {
    console.error('Database dispatch creation failed:', error);
    throw new Error('Failed to create dispatch log. Please try again later.', { cause: error });
  }
}

export async function updateDispatchStatusInPg(
  logId: string,
  status: DispatchStatus
): Promise<StockDispatchLog | null> {
  try {
    await ensureInitialSeedInPg();

    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(dispatchLogs)
        .where(eq(dispatchLogs.id, logId))
        .limit(1);

      const existing = existingRows[0];
      if (!existing) return null;

      const updatedRows = await tx
        .update(dispatchLogs)
        .set({ status, updatedAt: new Date() })
        .where(eq(dispatchLogs.id, logId))
        .returning();

      const updated = updatedRows[0];

      if (status === 'Selesai & Diterima' && existing.status !== 'Selesai & Diterima') {
        const normTarget = normalizeBranchId(existing.targetOutletId);
        const inv = await tx
          .select()
          .from(outletInventory)
          .where(
            and(
              eq(outletInventory.outletId, normTarget),
              eq(outletInventory.productId, existing.productId)
            )
          )
          .limit(1);

        if (inv[0]) {
          const nextStock = inv[0].stockQty + existing.quantity;
          await tx
            .update(outletInventory)
            .set({ stockQty: nextStock, updatedAt: new Date() })
            .where(eq(outletInventory.id, inv[0].id));
          await tx
            .update(inventoryItems)
            .set({ stock: nextStock, updatedAt: new Date() })
            .where(
              and(
                eq(inventoryItems.outletId, normTarget),
                eq(inventoryItems.productId, existing.productId)
              )
            );
          await tx.insert(stockLogs).values({
            outletId: normTarget,
            productId: existing.productId,
            changeAmount: existing.quantity,
            reason: 'RESTOCK',
            note: `Konfirmasi terima barang ${logId}`,
          });
        }
      }

      return {
        id: updated.id,
        timestamp: updated.timestamp,
        fromOutletOrKitchen: updated.fromOutletOrKitchen,
        targetOutletId: normalizeBranchId(updated.targetOutletId),
        targetOutletName: updated.targetOutletName,
        productName: updated.productName,
        quantity: updated.quantity,
        courierName: updated.courierName,
        courierPhone: updated.courierPhone,
        status: updated.status as DispatchStatus,
        notes: updated.notes ?? undefined,
      };
    });
  } catch (error) {
    console.error('Database dispatch status update failed:', error);
    throw new Error('Failed to update dispatch status. Please try again later.', { cause: error });
  }
}

export async function resetSeedInPg() {
  try {
    await db.delete(stockLogs);
    await db.delete(orderItems);
    await db.delete(orders);
    await db.delete(dispatchLogs);
    await db.delete(outletInventory);
    await db.delete(inventoryItems);
    seedPromise = null;
    await ensureInitialSeedInPg();
    return await getFullStateFromPg();
  } catch (error) {
    console.error('Database seed reset failed:', error);
    throw new Error('Failed to reset database seed. Please try again later.', { cause: error });
  }
}
