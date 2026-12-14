/**
 * Real-time API Client & Database Synchronization Service
 * Connects storefront, outlet POS verification, and admin dashboards with PostgreSQL APIs.
 */

import { type VariantStock, type StockDispatchLog, type DispatchStatus } from '../utils/inventoryManager';
import {
  type DirectOrder,
  type OrderStatus,
  type StockLogEntry,
  INITIAL_DIRECT_ORDERS,
} from '../utils/orderManager';
import { INITIAL_OUTLET_STOCKS, INITIAL_DISPATCH_LOGS } from '../data/initialInventory';
import { performStaffLoginRequest, type StaffLoginResponse } from '../utils/staffAuthClient';
import { type OrderVerificationResult } from '../utils/orderVerification';

export type { StaffLoginResponse };

export const CLIENT_API_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_KEY) ||
  'ch_sec_bdl_2026_99x7';

export interface SyncDataPayload {
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  dispatchLogs: StockDispatchLog[];
  stockLogs?: StockLogEntry[];
  lastUpdated: string;
  version: number;
}

export type SyncStatus = 'connected' | 'syncing' | 'offline' | 'error';

const STORAGE_KEY = 'cheeseholic_db_cache_v2';

export function deduplicateOrders(orders: DirectOrder[]): DirectOrder[] {
  if (!Array.isArray(orders)) return [];
  const seen = new Set<string>();
  const unique: DirectOrder[] = [];
  for (const o of orders) {
    if (!o || !o.id) continue;
    if (o.id.startsWith('CH-TEST-SYNC')) continue;
    if (!seen.has(o.id)) {
      seen.add(o.id);
      unique.push({
        ...o,
        orderCode: o.orderCode || o.id,
      });
    }
  }
  return unique;
}

export function loadLocalCache(): SyncDataPayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.orders) {
        parsed.orders = deduplicateOrders(parsed.orders);
      }
      return parsed;
    }
  } catch {
    // fallback
  }
  return {
    orders: deduplicateOrders(INITIAL_DIRECT_ORDERS),
    inventory: INITIAL_OUTLET_STOCKS,
    dispatchLogs: INITIAL_DISPATCH_LOGS,
    stockLogs: [],
    lastUpdated: new Date().toISOString(),
    version: 1,
  };
}

export function saveLocalCache(data: SyncDataPayload): void {
  try {
    if (data.orders) {
      data.orders = deduplicateOrders(data.orders);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

const defaultHeaders: Record<string, string> = {
  'Content-Type': 'application/json',
  'x-api-key': CLIENT_API_KEY,
  'x-requested-with': 'cheeseholic-client',
};

// Kept strictly in JS memory (never written to localStorage/sessionStorage)
let staffBearerToken: string | null = null;

export function setStaffAuthToken(token: string | null): void {
  staffBearerToken = token;
}

function getStaffHeaders(): Record<string, string> {
  return staffBearerToken
    ? { ...defaultHeaders, Authorization: `Bearer ${staffBearerToken}` }
    : defaultHeaders;
}

export async function warmupAuthServer(): Promise<void> {
  try {
    await fetch('/api/health', { method: 'GET', cache: 'no-store' });
  } catch {
    // Best-effort warmup only
  }
}

export async function loginStaffAccount(
  username: string,
  password: string
): Promise<StaffLoginResponse> {
  const result = await performStaffLoginRequest({
    fetchImpl: fetch,
    url: '/api/auth/login',
    headers: defaultHeaders,
    username,
    password,
  });

  if (result.success && result.token && result.user) {
    setStaffAuthToken(result.token);
    return { success: true, user: result.user };
  }

  return {
    success: false,
    code: result.code,
    error: result.error || 'Username atau password tidak valid.',
  };
}

export async function logoutStaffAccount(): Promise<void> {
  setStaffAuthToken(null);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: defaultHeaders,
    });
  } catch {
    // ignore
  }
}

// 1. Fetch Sync
export async function fetchRemoteSync(): Promise<SyncDataPayload | null> {
  try {
    const res = await fetch('/api/sync', {
      method: 'GET',
      headers: defaultHeaders,
    });
    if (!res.ok) {
      throw new Error(`Sync HTTP error: ${res.status}`);
    }
    const json = await res.json();
    if (json.success && json.data) {
      if (json.data.orders) {
        json.data.orders = deduplicateOrders(json.data.orders);
      }
      saveLocalCache(json.data);
      return json.data;
    }
  } catch (err) {
    console.warn('[Sync] Using cached database due to network state:', err);
  }
  return null;
}

// 2. Post New Customer Order (PENDING_VERIFICATION)
export async function createRemoteOrder(order: DirectOrder): Promise<{
  success: boolean;
  error?: string;
  order?: DirectOrder;
  inventory?: Record<string, Record<string, VariantStock>>;
}> {
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: defaultHeaders,
      body: JSON.stringify(order),
    });
    const json = await res.json();
    if (json.success) {
      return { success: true, order: json.order, inventory: json.inventory };
    }
    return { success: false, error: json.error || 'Gagal membuat pesanan.' };
  } catch (err) {
    console.warn('[Order] Remote creation error, falling back locally:', err);
  }
  return { success: false };
}

// 2b. Fast Order Code Verification Lookup (GET /api/orders/verify?code=...)
export async function verifyRemoteOrderLookup(
  code: string,
  outletId?: string
): Promise<{
  success: boolean;
  verification?: OrderVerificationResult;
  error?: string;
}> {
  try {
    const params = new URLSearchParams({ code: code.trim().toUpperCase() });
    if (outletId) params.set('outletId', outletId);
    const res = await fetch(`/api/orders/verify?${params.toString()}`, {
      method: 'GET',
      headers: getStaffHeaders(),
      cache: 'no-store',
    });
    const json = await res.json();
    if (json.success && json.verification) {
      return { success: true, verification: json.verification };
    }
    return { success: false, error: json.error || 'Gagal mencari kode pesanan.' };
  } catch (err) {
    console.warn('[Verify] Remote lookup failed:', err);
    return { success: false, error: 'Tidak dapat terhubung ke server verifikasi.' };
  }
}

// 2c. Atomic Order Verification & Completion (POST /api/orders/verify)
export async function completeRemoteOrderVerification(code: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  order?: DirectOrder;
  inventory?: Record<string, Record<string, VariantStock>>;
  stockLogs?: StockLogEntry[];
}> {
  try {
    const res = await fetch('/api/orders/verify', {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify({ code: code.trim().toUpperCase() }),
    });
    const json = await res.json();
    return {
      success: !!json.success,
      message: json.message,
      error: json.error,
      order: json.order,
      inventory: json.inventory,
      stockLogs: json.stockLogs,
    };
  } catch (err) {
    console.warn('[Verify] Atomic completion error:', err);
    return {
      success: false,
      error: 'Gagal terhubung ke database saat memverifikasi pesanan.',
    };
  }
}

// 3. Update Order Status
export async function updateRemoteOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<{
  success: boolean;
  order?: DirectOrder;
  inventory?: Record<string, Record<string, VariantStock>>;
  stockLogs?: StockLogEntry[];
}> {
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      headers: getStaffHeaders(),
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    return {
      success: !!json.success,
      order: json.order,
      inventory: json.inventory,
      stockLogs: json.stockLogs,
    };
  } catch (err) {
    console.warn('[Order] Status update error:', err);
    return { success: false };
  }
}

// 4. Update Stock
export async function updateRemoteStock(
  outletId: string,
  productId: string,
  stock: number,
  reason: 'RESTOCK' | 'ADJUSTMENT' = 'ADJUSTMENT',
  note?: string
): Promise<{
  success: boolean;
  inventory?: Record<string, Record<string, VariantStock>>;
  stockLogs?: StockLogEntry[];
}> {
  try {
    const res = await fetch('/api/inventory', {
      method: 'PUT',
      headers: getStaffHeaders(),
      body: JSON.stringify({ outletId, productId, stock, reason, note }),
    });
    const json = await res.json();
    return {
      success: !!json.success,
      inventory: json.inventory,
      stockLogs: json.stockLogs,
    };
  } catch (err) {
    console.warn('[Stock] Remote update error:', err);
    return { success: false };
  }
}

// 4b. Admin Pusat Restock Endpoint
export async function restockRemoteInventory(
  outletId: string,
  productId: string,
  quantity: number,
  note?: string
): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  inventory?: Record<string, Record<string, VariantStock>>;
  stockLogs?: StockLogEntry[];
}> {
  try {
    const res = await fetch('/api/inventory/restock', {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify({ outletId, productId, quantity, note }),
    });
    const json = await res.json();
    return {
      success: !!json.success,
      message: json.message,
      error: json.error,
      inventory: json.inventory,
      stockLogs: json.stockLogs,
    };
  } catch (err) {
    console.warn('[Restock] Remote restock error:', err);
    return { success: false, error: 'Gagal menghubungi server restok.' };
  }
}

// 5. Post Kitchen Dispatch Log
export async function createRemoteDispatch(log: StockDispatchLog): Promise<boolean> {
  try {
    const res = await fetch('/api/dispatch', {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify(log),
    });
    const json = await res.json();
    return !!json.success;
  } catch (err) {
    console.warn('[Dispatch] Remote creation error:', err);
    return false;
  }
}

// 6. Update Delivery Status / Outlet Receipt
export async function updateRemoteCourierStatus(
  logId: string,
  status: DispatchStatus
): Promise<{
  success: boolean;
  log?: StockDispatchLog;
  inventory?: Record<string, Record<string, VariantStock>>;
}> {
  try {
    const res = await fetch(`/api/dispatch/${logId}/status`, {
      method: 'PATCH',
      headers: getStaffHeaders(),
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (json.success) {
      return {
        success: true,
        log: json.log,
        inventory: json.inventory,
      };
    }
  } catch (err) {
    console.warn('[Dispatch] Remote status update error:', err);
  }
  return { success: false };
}
