/**
 * Express API Router for Cheeseholic Fullstack & Vercel
 * Connects real-time with Neon PostgreSQL / Cloud SQL via DATABASE_URL / pool.
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import {
  initDatabase,
  getDatabase,
  addOrder,
  lookupOrderVerificationInMemory,
  verifyOrderInMemory,
  updateOrderStatus,
  updateStock,
  addDispatchLog,
  updateDispatchStatus,
  resetSeedData,
} from './db.ts';
import { isPostgresConfigured } from '../db/index.ts';
import {
  OrderStockConflictError,
  authenticateStaffFromPg,
  completeOrderVerificationInPg,
  createDispatchInPg,
  createOrderInPg,
  getFullStateFromPg,
  getInventoryMapFromPg,
  getStockLogsFromPg,
  lookupOrderVerificationInPg,
  resetSeedInPg,
  restockOutletInPg,
  updateDispatchStatusInPg,
  updateOrderStatusInPg,
  updateStockInPg,
} from '../db/cheeseholicRepo.ts';
import { getOrCreateUser, getUsers } from '../db/users.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  authenticateStaffCredentials,
  canStaffAccessBranch,
  issueStaffToken,
  requireStaffAuth,
  type StaffAuthenticatedRequest,
} from './staffAuth.ts';
import { normalizeBranchId } from '../utils/branchFilter.ts';

export const apiRouter = express.Router();

// Initialize local JSON fallback DB on boot when PostgreSQL is not configured
if (!isPostgresConfigured()) {
  initDatabase();
}

export const VALID_API_KEY = process.env.CHEESEHOLIC_API_KEY || 'ch_sec_bdl_2026_99x7';

export function verifyApiKey(req: Request, res: Response, next: NextFunction): void {
  const apiKeyHeader = req.headers['x-api-key'] || req.headers['x-api-token'];
  const authHeader = req.headers['authorization'];

  let token = apiKeyHeader;
  if (!token && authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  if (
    token === VALID_API_KEY ||
    req.headers['x-requested-with'] === 'cheeseholic-client' ||
    !process.env.STRICT_API_KEY
  ) {
    next();
    return;
  }

  res.status(401).json({
    success: false,
    error: 'Unauthorized: Invalid or missing x-api-key header',
    message: 'Gunakan API Key Cheeseholic yang valid untuk mengakses database.',
  });
}

// 0. Enterprise Staff Authentication (Per-Outlet, Dapur Pusat & Admin Pusat)
apiRouter.post('/auth/login', async (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username.trim() || !password) {
    return res.status(400).json({
      success: false,
      error: 'Username dan password wajib diisi.',
    });
  }

  let account = null;
  if (isPostgresConfigured()) {
    try {
      account = await authenticateStaffFromPg(username, password);
    } catch (err: unknown) {
      const dbErrorDetail = err instanceof Error ? err.message : String(err);
      console.error('[Auth] PostgreSQL authentication error:', dbErrorDetail);
      return res.status(500).json({
        success: false,
        code: 'DATABASE_ERROR',
        error: `Koneksi database gagal: ${dbErrorDetail}`,
      });
    }
  } else {
    account = authenticateStaffCredentials(username, password);
  }

  if (!account) {
    return res.status(401).json({
      success: false,
      code: 'INVALID_CREDENTIALS',
      error: 'Username atau password salah. Periksa kembali kredensial cabang, dapur, atau pusat Anda.',
    });
  }

  const token = issueStaffToken(account);
  const now = new Date();
  const loggedInAt = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} WIB`;

  return res.json({
    success: true,
    token,
    user: {
      username: account.username,
      name: account.name,
      role: account.role,
      outletId: account.outletId,
      badgeColor: account.badgeColor,
      loggedInAt,
    },
  });
});

apiRouter.get('/auth/me', requireStaffAuth, (req: StaffAuthenticatedRequest, res: Response) => {
  return res.json({
    success: true,
    user: req.staff,
  });
});

apiRouter.post('/auth/logout', (_req: Request, res: Response) => {
  return res.json({ success: true });
});

// 1. Health & Server Status
apiRouter.get('/health', async (_req: Request, res: Response) => {
  try {
    if (isPostgresConfigured()) {
      const state = await getFullStateFromPg();
      return res.json({
        status: 'ok',
        system: 'Cheeseholic Unified Database API (PostgreSQL)',
        version: state.version,
        lastUpdated: state.lastUpdated,
        totalOrders: state.orders.length,
        activeDispatches: state.dispatchLogs.length,
      });
    }

    const db = getDatabase();
    return res.json({
      status: 'ok',
      system: 'Cheeseholic Unified Database API',
      version: db.version,
      lastUpdated: db.lastUpdated,
      totalOrders: db.orders.length,
      activeDispatches: db.dispatchLogs.length,
    });
  } catch (error: unknown) {
    console.error('Health check failed:', error);
    return res.status(500).json({ status: 'error', error: 'Database unavailable' });
  }
});

// 2. Full Database Sync for Storefront, Outlets, Kitchen, and Admin
apiRouter.get('/sync', verifyApiKey, async (_req: Request, res: Response) => {
  try {
    if (isPostgresConfigured()) {
      const data = await getFullStateFromPg();
      return res.json({ success: true, data });
    }

    const db = getDatabase();
    return res.json({
      success: true,
      data: {
        orders: db.orders,
        inventory: db.inventory,
        dispatchLogs: db.dispatchLogs,
        stockLogs: db.stockLogs,
        lastUpdated: db.lastUpdated,
        version: db.version,
      },
    });
  } catch (error: unknown) {
    console.error('Failed to sync state:', error);
    const db = getDatabase();
    return res.json({
      success: true,
      data: {
        orders: db.orders,
        inventory: db.inventory,
        dispatchLogs: db.dispatchLogs,
        stockLogs: db.stockLogs,
        lastUpdated: db.lastUpdated,
        version: db.version,
      },
    });
  }
});

// 3. Create Customer Order (Status: PENDING_VERIFICATION, generates CH-<BRANCH>-XXXX)
apiRouter.post('/orders', verifyApiKey, async (req: Request, res: Response) => {
  const orderData = req.body;
  if (!orderData || !orderData.outletId || !Array.isArray(orderData.items) || orderData.items.length === 0) {
    return res.status(400).json({ success: false, error: 'Data pesanan atau cabang outlet tidak lengkap.' });
  }

  const sanitizedItems = [];
  let computedQty = 0;
  let computedTotal = 0;
  for (const item of orderData.items) {
    const qty = Number(item?.qty);
    if (!item || typeof item.productId !== 'string' || !item.productId.trim() || !Number.isInteger(qty) || qty < 1 || qty > 500) {
      return res.status(400).json({ success: false, error: 'Jumlah atau varian item pesanan tidak valid.' });
    }
    const unitPrice = typeof item.price === 'number' && item.price > 0 ? item.price : 25000;
    const subtotal = qty * unitPrice;
    computedQty += qty;
    computedTotal += subtotal;
    sanitizedItems.push({
      ...item,
      qty,
      price: unitPrice,
      subtotal,
    });
  }

  const normalizedOrder = {
    ...orderData,
    items: sanitizedItems,
    totalQty: computedQty,
    totalPrice: computedTotal,
    status: 'PENDING_VERIFICATION',
  };

  try {
    if (isPostgresConfigured()) {
      const result = await createOrderInPg(normalizedOrder);
      return res.status(201).json({
        success: true,
        message: `Pesanan ${result.order.orderCode || result.order.id} berhasil dicatat dengan status Menunggu Verifikasi Outlet.`,
        order: result.order,
        inventory: result.inventory,
      });
    }

    const result = addOrder(normalizedOrder);
    return res.status(201).json({
      success: true,
      message: `Pesanan ${result.order.orderCode || result.order.id} berhasil dicatat.`,
      order: result.order,
      inventory: result.inventory,
    });
  } catch (error: unknown) {
    if (error instanceof OrderStockConflictError) {
      return res.status(409).json({ success: false, error: error.message });
    }
    console.error('Order creation failed:', error);
    return res.status(500).json({
      success: false,
      error: 'Gagal menyimpan pesanan ke database. Silakan coba lagi sesaat.',
    });
  }
});

// 3b. Fast Code Lookup for Outlet Verification (GET /api/orders/verify?code=...)
apiRouter.get('/orders/verify', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const staff = req.staff!;

  if (staff.role === 'kitchen') {
    return res.status(403).json({
      success: false,
      error: 'Akses verifikasi kode pesanan khusus untuk Pegawai Outlet atau Admin Pusat.',
    });
  }

  // Strict Branch-Scoped Security:
  // Outlet staff is strictly locked to session.outletId; never trusts client-supplied outletId.
  const queryOutletId = typeof req.query.outletId === 'string' ? req.query.outletId : '';
  const scopedOutletId =
    staff.role === 'outlet'
      ? normalizeBranchId(staff.outletId || '')
      : normalizeBranchId(queryOutletId || staff.outletId || 'kedaton');

  if (!scopedOutletId) {
    return res.status(403).json({
      success: false,
      error: 'Akun pegawai belum terhubung ke cabang outlet mana pun.',
    });
  }

  try {
    const verification = isPostgresConfigured()
      ? await lookupOrderVerificationInPg(code, scopedOutletId)
      : lookupOrderVerificationInMemory(code, scopedOutletId);

    return res.json({
      success: true,
      verification,
    });
  } catch (error) {
    console.error('Order code verification lookup failed:', error);
    return res.status(500).json({
      success: false,
      error: 'Gagal mencari kode pesanan di database.',
    });
  }
});

// 3c. Atomic Verification & Completion (POST /api/orders/verify & PATCH /api/orders/:code/verify)
async function handleVerifyAndCompleteOrder(req: StaffAuthenticatedRequest, res: Response) {
  const staff = req.staff!;
  const rawCode =
    (typeof req.body?.code === 'string' && req.body.code) ||
    (typeof req.params?.code === 'string' && req.params.code) ||
    '';

  if (staff.role !== 'outlet' || !staff.outletId) {
    return res.status(403).json({
      success: false,
      error: 'Hanya Pegawai Outlet pada cabang terkait yang dapat memverifikasi dan menyelesaikan pesanan.',
    });
  }

  const activeOutletId = normalizeBranchId(staff.outletId);

  try {
    if (isPostgresConfigured()) {
      const outcome = await completeOrderVerificationInPg({
        rawCode,
        activeOutletId,
        staffDbUserId: staff.dbUserId,
        staffUid: staff.sub,
        staffUsername: staff.username,
        staffName: staff.name,
      });

      return res.status(outcome.httpStatus).json({
        success: outcome.ok,
        message: outcome.message,
        error: outcome.ok ? undefined : outcome.message,
        verification: outcome.verification,
        order: outcome.order,
        inventory: outcome.inventory,
        stockLogs: outcome.stockLogs,
      });
    }

    const memOutcome = verifyOrderInMemory({
      rawCode,
      activeOutletId,
      staffUserId: staff.dbUserId ?? staff.sub,
      staffName: staff.name,
    });

    if (!memOutcome.ok) {
      return res.status(memOutcome.httpStatus).json({
        success: false,
        error: memOutcome.error,
        order: memOutcome.order,
      });
    }

    return res.json({
      success: true,
      message: `Pesanan ${memOutcome.order?.orderCode || memOutcome.order?.id} berhasil diverifikasi & stok cabang otomatis terpotong.`,
      order: memOutcome.order,
      inventory: memOutcome.inventory,
      stockLogs: memOutcome.stockLogs,
    });
  } catch (error) {
    console.error('Order verification execution failed:', error);
    return res.status(500).json({
      success: false,
      error: 'Gagal menjalankan transaksi verifikasi pesanan.',
    });
  }
}

apiRouter.post('/orders/verify', verifyApiKey, requireStaffAuth, handleVerifyAndCompleteOrder);
apiRouter.patch('/orders/:code/verify', verifyApiKey, requireStaffAuth, handleVerifyAndCompleteOrder);

const ALLOWED_ORDER_STATUSES = new Set([
  'PENDING_VERIFICATION',
  'COMPLETED',
  'CANCELLED',
  'Baru',
  'Diproses',
  'Siap',
  'Selesai',
  'Dibatalkan',
  'Batal',
]);

// 4. Update Order Status (legacy/KDS transitions with automatic BOM stock deduction on completion)
apiRouter.patch('/orders/:id/status', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const { status } = req.body;

  if (!status || typeof status !== 'string' || !ALLOWED_ORDER_STATUSES.has(status)) {
    return res.status(400).json({ success: false, error: 'Status pesanan baru tidak valid.' });
  }

  try {
    if (isPostgresConfigured()) {
      if (req.staff?.role === 'outlet') {
        const state = await getFullStateFromPg();
        const target = state.orders.find((o) => o.id === id || o.orderCode === id);
        if (target && !canStaffAccessBranch(req.staff, target.outletId)) {
          return res.status(403).json({ success: false, error: 'Akses ditolak untuk cabang lain.' });
        }
      }

      const updatedOrder = await updateOrderStatusInPg(id, status as Parameters<typeof updateOrderStatusInPg>[1], {
        staffDbUserId: req.staff?.dbUserId ?? null,
        staffName: req.staff?.name,
      });
      if (!updatedOrder) {
        return res.status(404).json({ success: false, error: `Pesanan dengan ID ${id} tidak ditemukan` });
      }
      const [inventory, stockLogs] = await Promise.all([
        getInventoryMapFromPg(),
        getStockLogsFromPg(req.staff?.role === 'outlet' ? req.staff.outletId : undefined),
      ]);
      return res.json({
        success: true,
        message: `Status pesanan ${id} berhasil diubah menjadi ${status}`,
        order: updatedOrder,
        inventory,
        stockLogs,
      });
    }

    if (req.staff?.role === 'outlet') {
      const target = getDatabase().orders.find((o) => o.id === id || o.orderCode === id);
      if (target && !canStaffAccessBranch(req.staff, target.outletId)) {
        return res.status(403).json({ success: false, error: 'Akses ditolak untuk cabang lain.' });
      }
    }

    const updatedOrder = updateOrderStatus(
      id,
      status as Parameters<typeof updateOrderStatus>[1],
      req.staff?.name
    );
    if (!updatedOrder) {
      return res.status(404).json({ success: false, error: `Pesanan dengan ID ${id} tidak ditemukan` });
    }
    const memDb = getDatabase();
    return res.json({
      success: true,
      message: `Status pesanan ${id} berhasil diubah menjadi ${status}`,
      order: updatedOrder,
      inventory: memDb.inventory,
      stockLogs: memDb.stockLogs,
    });
  } catch (error: unknown) {
    console.error('Order status update error:', error);
    return res.status(500).json({ success: false, error: 'Gagal memperbarui status pesanan' });
  }
});

// 5. Update Inventory Stock (Outlet adjustment or Admin restock)
apiRouter.put('/inventory', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const { outletId, productId, stock, reason, note } = req.body;
  if (!outletId || !productId || typeof stock !== 'number') {
    return res.status(400).json({ success: false, error: 'Parameter outletId, productId, dan stock wajib diisi' });
  }

  if (req.staff && !canStaffAccessBranch(req.staff, String(outletId))) {
    return res.status(403).json({ success: false, error: 'Akses ditolak untuk mengubah stok cabang lain.' });
  }

  try {
    if (isPostgresConfigured()) {
      const ok = await updateStockInPg(outletId, productId, Math.max(0, stock), {
        reason: reason === 'RESTOCK' ? 'RESTOCK' : 'ADJUSTMENT',
        note: typeof note === 'string' ? note : undefined,
        staffDbUserId: req.staff?.dbUserId ?? null,
      });
      if (!ok) {
        return res.status(404).json({ success: false, error: 'Outlet atau varian tidak ditemukan' });
      }
      const [inventory, stockLogs] = await Promise.all([
        getInventoryMapFromPg(),
        getStockLogsFromPg(req.staff?.role === 'outlet' ? req.staff.outletId : undefined),
      ]);
      return res.json({
        success: true,
        message: `Stok ${productId} di outlet ${outletId} diperbarui menjadi ${stock} box`,
        inventory,
        stockLogs,
      });
    }

    const success = updateStock(
      outletId,
      productId,
      Math.max(0, stock),
      reason === 'RESTOCK' ? 'RESTOCK' : 'ADJUSTMENT',
      typeof note === 'string' ? note : undefined,
      req.staff?.name
    );
    if (!success) {
      return res.status(404).json({ success: false, error: 'Outlet atau varian tidak ditemukan' });
    }

    return res.json({
      success: true,
      message: `Stok ${productId} di outlet ${outletId} diperbarui menjadi ${stock} box`,
      inventory: getDatabase().inventory,
      stockLogs: getDatabase().stockLogs,
    });
  } catch (error: unknown) {
    console.error('Stock update error:', error);
    return res.status(500).json({ success: false, error: 'Gagal memperbarui stok outlet' });
  }
});

// 5b. Admin Pusat / Kitchen Direct Restock (POST /api/inventory/restock)
apiRouter.post('/inventory/restock', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  if (req.staff?.role !== 'admin' && req.staff?.role !== 'kitchen') {
    return res.status(403).json({ success: false, error: 'Hanya Admin Pusat atau Dapur Pusat yang dapat melakukan restok cabang.' });
  }

  const { outletId, productId, quantity, note } = req.body;
  const qty = Number(quantity);
  if (!outletId || !productId || !Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ success: false, error: 'Cabang, varian, dan jumlah restok (>0) wajib diisi.' });
  }

  try {
    if (isPostgresConfigured()) {
      const outcome = await restockOutletInPg({
        outletId: String(outletId),
        productId: String(productId),
        addQty: qty,
        note: typeof note === 'string' ? note : undefined,
        staffDbUserId: req.staff?.dbUserId ?? null,
      });
      if (!outcome.ok) {
        return res.status(404).json({ success: false, error: 'Cabang atau produk tidak ditemukan.' });
      }
      const [inventory, stockLogs] = await Promise.all([
        getInventoryMapFromPg(),
        getStockLogsFromPg(),
      ]);
      return res.json({
        success: true,
        message: `Restok +${qty} box berhasil ditambahkan ke ${outletId}.`,
        inventory,
        stockLogs,
      });
    }

    const db = getDatabase();
    const norm = normalizeBranchId(String(outletId));
    const current = db.inventory[norm]?.[String(productId)]?.stock ?? 0;
    const ok = updateStock(norm, String(productId), current + qty, 'RESTOCK', note, req.staff?.name);
    if (!ok) {
      return res.status(404).json({ success: false, error: 'Cabang atau produk tidak ditemukan.' });
    }
    return res.json({
      success: true,
      message: `Restok +${qty} box berhasil ditambahkan ke ${norm}.`,
      inventory: getDatabase().inventory,
      stockLogs: getDatabase().stockLogs,
    });
  } catch (error) {
    console.error('Restock failed:', error);
    return res.status(500).json({ success: false, error: 'Gagal memproses restok inventaris.' });
  }
});

// 5c. Stock Logs Audit Endpoint
apiRouter.get('/stock-logs', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const staff = req.staff!;
  const scopedOutlet =
    staff.role === 'outlet'
      ? normalizeBranchId(staff.outletId || '')
      : typeof req.query.outletId === 'string' && req.query.outletId
      ? normalizeBranchId(req.query.outletId)
      : undefined;

  try {
    if (isPostgresConfigured()) {
      const logs = await getStockLogsFromPg(scopedOutlet);
      return res.json({ success: true, stockLogs: logs });
    }
    const db = getDatabase();
    const logs = scopedOutlet
      ? db.stockLogs.filter((l) => normalizeBranchId(l.outletId) === scopedOutlet)
      : db.stockLogs;
    return res.json({ success: true, stockLogs: logs });
  } catch (error) {
    console.error('Failed to read stock logs:', error);
    return res.status(500).json({ success: false, error: 'Gagal mengambil log perubahan stok.' });
  }
});

// 6. Kitchen Dispatch Log Creation (Driver Online)
apiRouter.post('/dispatch', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  if (req.staff?.role === 'outlet') {
    return res.status(403).json({ success: false, error: 'Hanya Dapur Pusat atau Admin Pusat yang dapat mengirim batch stok.' });
  }

  const dispatchData = req.body;
  if (!dispatchData || !dispatchData.targetOutletId || !dispatchData.quantity) {
    return res.status(400).json({ success: false, error: 'Data pengiriman stok dapur tidak lengkap' });
  }

  try {
    if (isPostgresConfigured()) {
      const newLog = await createDispatchInPg(dispatchData);
      const inventory = await getInventoryMapFromPg();
      return res.status(201).json({
        success: true,
        message: `Pengiriman ${newLog.quantity} box ${newLog.productName} ke ${newLog.targetOutletName} berhasil dicatat.`,
        log: newLog,
        inventory,
      });
    }

    const newLog = addDispatchLog(dispatchData);
    return res.status(201).json({
      success: true,
      message: `Pengiriman ${newLog.quantity} box ${newLog.productName} ke ${newLog.targetOutletName} berhasil dicatat.`,
      log: newLog,
      inventory: getDatabase().inventory,
    });
  } catch (error: unknown) {
    console.error('Dispatch creation error:', error);
    return res.status(500).json({ success: false, error: 'Gagal mencatat pengiriman dapur' });
  }
});

// 7. Update Delivery Status / Outlet Receipt Confirmation
apiRouter.patch('/dispatch/:id/status', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ success: false, error: 'Status pengiriman wajib disertakan' });
  }

  try {
    if (isPostgresConfigured()) {
      if (req.staff?.role === 'outlet') {
        const state = await getFullStateFromPg();
        const target = state.dispatchLogs.find((d) => d.id === id);
        if (target && !canStaffAccessBranch(req.staff, target.targetOutletId)) {
          return res.status(403).json({ success: false, error: 'Akses ditolak untuk pengiriman cabang lain.' });
        }
      }

      const updatedLog = await updateDispatchStatusInPg(id, status);
      if (!updatedLog) {
        return res.status(404).json({ success: false, error: `Log pengiriman dengan ID ${id} tidak ditemukan` });
      }
      const inventory = await getInventoryMapFromPg();
      return res.json({
        success: true,
        message: `Status pengiriman ${id} diperbarui menjadi ${status}`,
        log: updatedLog,
        inventory,
      });
    }

    if (req.staff?.role === 'outlet') {
      const target = getDatabase().dispatchLogs.find((d) => d.id === id);
      if (target && !canStaffAccessBranch(req.staff, target.targetOutletId)) {
        return res.status(403).json({ success: false, error: 'Akses ditolak untuk pengiriman cabang lain.' });
      }
    }

    const updatedLog = updateDispatchStatus(id, status);
    if (!updatedLog) {
      return res.status(404).json({ success: false, error: `Log pengiriman dengan ID ${id} tidak ditemukan` });
    }

    return res.json({
      success: true,
      message: `Status pengiriman ${id} diperbarui menjadi ${status}`,
      log: updatedLog,
      inventory: getDatabase().inventory,
    });
  } catch (error: unknown) {
    console.error('Dispatch status update error:', error);
    return res.status(500).json({ success: false, error: 'Gagal memperbarui status pengiriman' });
  }
});

// 8. Reset Seed Data
apiRouter.post('/reset-seed', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  if (req.staff?.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Hanya Admin Pusat yang dapat mereset database.' });
  }

  try {
    if (isPostgresConfigured()) {
      const data = await resetSeedInPg();
      return res.json({
        success: true,
        message: 'Database PostgreSQL berhasil di-reset ke data default awal Cheeseholic.',
        data,
      });
    }

    const db = resetSeedData();
    return res.json({
      success: true,
      message: 'Database berhasil di-reset ke data default awal Cheeseholic.',
      data: db,
    });
  } catch (error: unknown) {
    console.error('Seed reset error:', error);
    return res.status(500).json({ success: false, error: 'Gagal melakukan reset database' });
  }
});

// 9. Firebase-Authenticated Users API
apiRouter.get('/users', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.uid && req.user?.email) {
      await getOrCreateUser(req.user.uid, req.user.email);
    }
    const list = await getUsers();
    return res.json({ success: true, users: list });
  } catch (error: unknown) {
    console.error('Failed to fetch users:', error);
    return res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Ensure unhandled /api/* routes and middleware errors always return JSON (never HTML)
apiRouter.use((_req: Request, res: Response) => {
  return res.status(404).json({
    success: false,
    error: 'Endpoint API tidak ditemukan.',
  });
});

apiRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Cheeseholic API] Unhandled error:', err);
  return res.status(500).json({
    success: false,
    error: 'Terjadi gangguan pada server API. Silakan coba lagi sesaat.',
  });
});
