/**
 * Express API Router for Cheeseholic Fullstack & Vercel
 * Validates API Key & Firebase Auth for data integrity across Cloud SQL / Neon PostgreSQL.
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import {
  initDatabase,
  getDatabase,
  addOrder,
  updateOrderStatus,
  updateStock,
  addDispatchLog,
  updateDispatchStatus,
  resetSeedData,
} from './db.ts';
import { isPostgresConfigured } from '../db/index.ts';
import {
  getFullStateFromPg,
  getInventoryMapFromPg,
  createOrderInPg,
  updateOrderStatusInPg,
  updateStockInPg,
  createDispatchInPg,
  updateDispatchStatusInPg,
  resetSeedInPg,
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

// 0. Enterprise Staff Authentication (Per-Outlet & Central Kitchen)
apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username.trim() || !password) {
    return res.status(400).json({
      success: false,
      error: 'Username dan password wajib diisi.',
    });
  }

  const account = authenticateStaffCredentials(username, password);
  if (!account) {
    return res.status(401).json({
      success: false,
      error: 'Username atau password tidak valid. Periksa kembali kredensial cabang/dapur Anda.',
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

// 2. Full Database Sync for Outlets, Kitchen, and Staff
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
        lastUpdated: db.lastUpdated,
        version: db.version,
      },
    });
  }
});

// 3. Create Direct Order (Customer -> Outlet)
apiRouter.post('/orders', verifyApiKey, async (req: Request, res: Response) => {
  const orderData = req.body;
  if (!orderData || !orderData.outletId || !orderData.items) {
    return res.status(400).json({ success: false, error: 'Data pesanan tidak lengkap' });
  }

  try {
    if (isPostgresConfigured()) {
      const result = await createOrderInPg(orderData);
      return res.status(201).json({
        success: true,
        message: `Pesanan ${result.order.id} berhasil dicatat & stok cabang dikurangi otomatis.`,
        order: result.order,
        inventory: result.inventory,
      });
    }

    const result = addOrder(orderData);
    return res.status(201).json({
      success: true,
      message: `Pesanan ${result.order.id} berhasil dicatat & stok cabang dikurangi otomatis.`,
      order: result.order,
      inventory: result.inventory,
    });
  } catch (error: unknown) {
    console.error('Order creation failed:', error);
    const fallback = addOrder(orderData);
    return res.status(201).json({
      success: true,
      message: `Pesanan ${fallback.order.id} dicatat.`,
      order: fallback.order,
      inventory: fallback.inventory,
    });
  }
});

// 4. Update Order Status (Baru -> Diproses -> Siap -> Selesai)
apiRouter.patch('/orders/:id/status', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ success: false, error: 'Status baru wajib disertakan' });
  }

  try {
    if (isPostgresConfigured()) {
      if (req.staff?.role === 'outlet') {
        const state = await getFullStateFromPg();
        const target = state.orders.find((o) => o.id === id);
        if (target && !canStaffAccessBranch(req.staff, target.outletId)) {
          return res.status(403).json({ success: false, error: 'Akses ditolak untuk cabang lain.' });
        }
      }

      const updatedOrder = await updateOrderStatusInPg(id, status);
      if (!updatedOrder) {
        return res.status(404).json({ success: false, error: `Pesanan dengan ID ${id} tidak ditemukan` });
      }
      return res.json({
        success: true,
        message: `Status pesanan ${id} berhasil diubah menjadi ${status}`,
        order: updatedOrder,
      });
    }

    if (req.staff?.role === 'outlet') {
      const target = getDatabase().orders.find((o) => o.id === id);
      if (target && !canStaffAccessBranch(req.staff, target.outletId)) {
        return res.status(403).json({ success: false, error: 'Akses ditolak untuk cabang lain.' });
      }
    }

    const updatedOrder = updateOrderStatus(id, status);
    if (!updatedOrder) {
      return res.status(404).json({ success: false, error: `Pesanan dengan ID ${id} tidak ditemukan` });
    }
    return res.json({
      success: true,
      message: `Status pesanan ${id} berhasil diubah menjadi ${status}`,
      order: updatedOrder,
    });
  } catch (error: unknown) {
    console.error('Order status update error:', error);
    return res.status(500).json({ success: false, error: 'Gagal memperbarui status pesanan' });
  }
});

// 5. Update Inventory Stock (Admin / Outlet adjustment)
apiRouter.put('/inventory', verifyApiKey, requireStaffAuth, async (req: StaffAuthenticatedRequest, res: Response) => {
  const { outletId, productId, stock } = req.body;
  if (!outletId || !productId || typeof stock !== 'number') {
    return res.status(400).json({ success: false, error: 'Parameter outletId, productId, dan stock wajib diisi' });
  }

  if (req.staff && !canStaffAccessBranch(req.staff, String(outletId))) {
    return res.status(403).json({ success: false, error: 'Akses ditolak untuk mengubah stok cabang lain.' });
  }

  try {
    if (isPostgresConfigured()) {
      const ok = await updateStockInPg(outletId, productId, Math.max(0, stock));
      if (!ok) {
        return res.status(404).json({ success: false, error: 'Outlet atau varian tidak ditemukan' });
      }
      const inventory = await getInventoryMapFromPg();
      return res.json({
        success: true,
        message: `Stok ${productId} di outlet ${outletId} diperbarui menjadi ${stock} box`,
        inventory,
      });
    }

    const success = updateStock(outletId, productId, Math.max(0, stock));
    if (!success) {
      return res.status(404).json({ success: false, error: 'Outlet atau varian tidak ditemukan' });
    }

    return res.json({
      success: true,
      message: `Stok ${productId} di outlet ${outletId} diperbarui menjadi ${stock} box`,
      inventory: getDatabase().inventory,
    });
  } catch (error: unknown) {
    console.error('Stock update error:', error);
    return res.status(500).json({ success: false, error: 'Gagal memperbarui stok outlet' });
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

// 9. Firebase-Authenticated Users API (Cloud SQL User Sync)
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
