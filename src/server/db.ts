/**
 * File-based JSON Database Engine for Cheeseholic (Fallback when PostgreSQL is not configured)
 */

import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_OUTLET_STOCKS, INITIAL_DISPATCH_LOGS } from '../data/initialInventory.ts';
import {
  INITIAL_DIRECT_ORDERS,
  type DirectOrder,
  type OrderStatus,
  type StockLogEntry,
  generateBranchOrderCode,
  isOrderCompleted,
  isOrderCancelled,
} from '../utils/orderManager.ts';
import {
  type VariantStock,
  type StockDispatchLog,
  type DispatchStatus,
  dispatchStockTransfer,
} from '../utils/inventoryManager.ts';
import { normalizeBranchId } from '../utils/branchFilter.ts';
import {
  type OrderVerificationResult,
  applyAtomicOrderVerificationInMemory,
  evaluateOrderVerificationState,
  normalizeOrderCodeInput,
} from '../utils/orderVerification.ts';

export interface DatabaseSchema {
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  dispatchLogs: StockDispatchLog[];
  stockLogs: StockLogEntry[];
  lastUpdated: string;
  version: number;
}

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'database.json');

let inMemoryDb: DatabaseSchema = {
  orders: INITIAL_DIRECT_ORDERS,
  inventory: INITIAL_OUTLET_STOCKS,
  dispatchLogs: INITIAL_DISPATCH_LOGS,
  stockLogs: [],
  lastUpdated: new Date().toISOString(),
  version: 1,
};

export function initDatabase(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed: DatabaseSchema = JSON.parse(raw);

      const seenOrderIds = new Set<string>();
      const cleanOrders: DirectOrder[] = [];
      for (const order of parsed.orders || []) {
        if (!order || !order.id) continue;
        if (order.id.startsWith('CH-TEST-SYNC')) continue;
        if (!seenOrderIds.has(order.id)) {
          seenOrderIds.add(order.id);
          cleanOrders.push({
            ...order,
            orderCode: order.orderCode || order.id,
          });
        }
      }
      parsed.orders = cleanOrders;
      parsed.stockLogs = Array.isArray(parsed.stockLogs) ? parsed.stockLogs : [];
      inMemoryDb = parsed;
    } else {
      saveDatabase();
    }
  } catch (err) {
    console.warn('[DB] Using in-memory fallback due to storage error:', err);
  }
  return inMemoryDb;
}

export function saveDatabase(): void {
  try {
    inMemoryDb.lastUpdated = new Date().toISOString();
    inMemoryDb.version += 1;
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(inMemoryDb, null, 2), 'utf-8');
  } catch (err) {
    console.error('[DB] Failed to persist database to disk:', err);
  }
}

export function getDatabase(): DatabaseSchema {
  return inMemoryDb;
}

export function addOrder(newOrder: DirectOrder): {
  order: DirectOrder;
  inventory: Record<string, Record<string, VariantStock>>;
} {
  const normalizedOutletId = normalizeBranchId(newOrder.outletId);
  const orderCode =
    newOrder.orderCode ||
    (newOrder.id.startsWith('CH-') ? newOrder.id : generateBranchOrderCode(normalizedOutletId));

  const storedOrder: DirectOrder = {
    ...newOrder,
    id: newOrder.id || orderCode,
    orderCode,
    outletId: normalizedOutletId,
  };

  const existingIdx = inMemoryDb.orders.findIndex((o) => o.id === storedOrder.id);
  if (existingIdx !== -1) {
    inMemoryDb.orders[existingIdx] = storedOrder;
  } else {
    inMemoryDb.orders.unshift(storedOrder);
  }

  // Legacy 'Baru' orders deduct immediately (unit test compatibility);
  // New PENDING_VERIFICATION orders deduct strictly upon outlet verification.
  if (storedOrder.status === 'Baru') {
    const outletStocks = inMemoryDb.inventory[normalizedOutletId];
    if (outletStocks) {
      storedOrder.items.forEach((item) => {
        if (outletStocks[item.productId]) {
          outletStocks[item.productId].stock = Math.max(
            0,
            outletStocks[item.productId].stock - item.qty
          );
        }
      });
    }
  }

  saveDatabase();
  return { order: storedOrder, inventory: inMemoryDb.inventory };
}

export function lookupOrderVerificationInMemory(
  rawCode: string,
  activeOutletId: string
): OrderVerificationResult {
  const code = normalizeOrderCodeInput(rawCode);
  const found =
    inMemoryDb.orders.find((o) => normalizeOrderCodeInput(o.orderCode || o.id) === code) || null;
  return evaluateOrderVerificationState({
    rawCode: code,
    activeOutletId,
    order: found,
  });
}

export function verifyOrderInMemory(params: {
  rawCode: string;
  activeOutletId: string;
  staffUserId?: number | string | null;
  staffName: string;
}) {
  const result = applyAtomicOrderVerificationInMemory({
    rawCode: params.rawCode,
    activeOutletId: params.activeOutletId,
    staffUserId: params.staffUserId,
    staffName: params.staffName,
    orders: inMemoryDb.orders,
    inventory: inMemoryDb.inventory,
    stockLogs: inMemoryDb.stockLogs,
  });

  if (result.ok) {
    inMemoryDb.orders = result.orders;
    inMemoryDb.inventory = result.inventory;
    inMemoryDb.stockLogs = result.stockLogs.slice(0, 200);
    saveDatabase();
  }

  return result;
}

export function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  staffName?: string
): DirectOrder | null {
  const order = inMemoryDb.orders.find(
    (o) => o.id === orderId || (o.orderCode && o.orderCode === orderId)
  );
  if (!order) return null;

  const wasFinished = isOrderCompleted(order.status) || isOrderCancelled(order.status);
  const willComplete = isOrderCompleted(status);

  if (!wasFinished && willComplete) {
    const normOutletId = normalizeBranchId(order.outletId);
    const outletStocks = inMemoryDb.inventory[normOutletId];
    if (outletStocks) {
      order.items.forEach((item) => {
        const slot = outletStocks[item.productId];
        if (!slot) return;
        const deducted = Math.min(slot.stock, Math.max(0, item.qty));
        if (deducted > 0) {
          slot.stock = Math.max(0, slot.stock - deducted);
          inMemoryDb.stockLogs.unshift({
            id: `SL-${Date.now()}-${item.productId}`,
            outletId: normOutletId,
            productId: item.productId,
            productName: item.productName,
            orderId: order.id,
            changeAmount: -deducted,
            reason: 'ORDER_VERIFIED',
            note: `Produksi KDS selesai (${order.orderCode || order.id})`,
            createdByName: staffName || null,
            createdAt: new Date().toISOString(),
          });
        }
      });
      inMemoryDb.stockLogs = inMemoryDb.stockLogs.slice(0, 200);
    }
    order.readByOutlet = true;
    order.verifiedByName = order.verifiedByName || staffName || null;
    order.verifiedAt = order.verifiedAt || new Date().toISOString();
    if (order.paymentMethod === 'Tunai' || order.paymentMethod === 'Tunai di Outlet') {
      order.paymentStatus = 'Lunas';
    }
  } else if (status === 'Diproses' || status === 'Siap') {
    order.readByOutlet = true;
  }

  order.status = status;
  saveDatabase();
  return order;
}

export function updateStock(
  outletId: string,
  productId: string,
  stock: number,
  reason: StockLogEntry['reason'] = 'ADJUSTMENT',
  note?: string,
  staffName?: string
): boolean {
  const norm = normalizeBranchId(outletId);
  if (inMemoryDb.inventory[norm] && inMemoryDb.inventory[norm][productId]) {
    const prev = inMemoryDb.inventory[norm][productId].stock;
    const next = Math.max(0, stock);
    inMemoryDb.inventory[norm][productId].stock = next;
    const delta = next - prev;
    if (delta !== 0) {
      inMemoryDb.stockLogs.unshift({
        id: `SL-${Date.now()}`,
        outletId: norm,
        productId,
        changeAmount: delta,
        reason,
        note: note || `Stok diperbarui menjadi ${next} box`,
        createdByName: staffName || null,
        createdAt: new Date().toISOString(),
      });
    }
    saveDatabase();
    return true;
  }
  return false;
}

export function addDispatchLog(newLog: StockDispatchLog): StockDispatchLog {
  inMemoryDb.dispatchLogs.unshift(newLog);

  if (newLog.status === 'Selesai & Diterima') {
    const res = dispatchStockTransfer(inMemoryDb.inventory, newLog);
    if (res.success) {
      inMemoryDb.inventory = res.updatedStocks;
    }
  }

  saveDatabase();
  return newLog;
}

export function updateDispatchStatus(logId: string, status: DispatchStatus): StockDispatchLog | null {
  const log = inMemoryDb.dispatchLogs.find((l) => l.id === logId);
  if (!log) return null;

  const previousStatus = log.status;
  log.status = status;

  if (status === 'Selesai & Diterima' && previousStatus !== 'Selesai & Diterima') {
    const res = dispatchStockTransfer(inMemoryDb.inventory, log);
    if (res.success) {
      inMemoryDb.inventory = res.updatedStocks;
    }
  }

  saveDatabase();
  return log;
}

export function resetSeedData(): DatabaseSchema {
  inMemoryDb = {
    orders: INITIAL_DIRECT_ORDERS,
    inventory: INITIAL_OUTLET_STOCKS,
    dispatchLogs: INITIAL_DISPATCH_LOGS,
    stockLogs: [],
    lastUpdated: new Date().toISOString(),
    version: inMemoryDb.version + 1,
  };
  saveDatabase();
  return inMemoryDb;
}
