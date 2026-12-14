import type { Product, Outlet } from './orderCalculator.ts';
import { type VariantStock, type StockDispatchLog, getStockStatusLevel } from './inventoryManager.ts';
import type { DirectOrder } from './orderManager.ts';

export interface BranchOption {
  id: string;
  shortName: string;
  label: string;
}

export const BRANCH_OPTIONS: BranchOption[] = [
  { id: 'kedaton', shortName: 'Kedaton', label: 'Outlet Kedaton' },
  { id: 'pahoman', shortName: 'Pahoman', label: 'Outlet Pahoman' },
  { id: 'uin-sukarame', shortName: 'UIN', label: 'Outlet UIN Sukarame' },
  { id: 'korpri', shortName: 'Korpri', label: 'Outlet Korpri' },
  { id: 'navara', shortName: 'Navara', label: 'Outlet Navara Foodpark' },
];

/**
 * Normalizes legacy 'uin' IDs to 'uin-sukarame' used in outlet catalog & inventory matrices.
 */
export function normalizeBranchId(branchId: string): string {
  if (!branchId) return '';
  const trimmed = branchId.trim().toLowerCase();
  if (trimmed === 'uin') return 'uin-sukarame';
  return trimmed;
}

/**
 * Returns true if an order/dispatch outletId matches the active branchId.
 */
export function matchesBranch(recordOutletId: string, activeBranchId: string): boolean {
  if (!recordOutletId || !activeBranchId) return false;
  return normalizeBranchId(recordOutletId) === normalizeBranchId(activeBranchId);
}

/**
 * Validates that checkout drawer can proceed: requires non-empty valid branch and >0 items.
 */
export function canCheckoutWithBranch(
  cart: Record<string, number>,
  selectedBranchId: string
): boolean {
  const normalized = normalizeBranchId(selectedBranchId);
  const validBranch = BRANCH_OPTIONS.some((b) => b.id === normalized);
  if (!validBranch) return false;

  const totalQty = Object.values(cart).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
  return totalQty > 0;
}

/**
 * Strictly filters orders for the active branch only.
 */
export function filterOrdersByBranch(
  orders: DirectOrder[],
  activeBranchId: string
): DirectOrder[] {
  if (!activeBranchId) return [];
  return orders.filter((order) => matchesBranch(order.outletId, activeBranchId));
}

export interface BranchInventoryRow {
  productId: string;
  productName: string;
  category: string;
  stock: number;
  minAlertThreshold: number;
  maxCapacity: number;
  status: 'Out of Stock' | 'Low Stock' | 'In Stock';
  restockNeeded: number;
}

/**
 * Builds strict branch-scoped inventory table rows.
 */
export function getBranchInventoryRows(
  products: Product[],
  inventoryState: Record<string, Record<string, VariantStock>>,
  activeBranchId: string
): BranchInventoryRow[] {
  const normalizedBranch = normalizeBranchId(activeBranchId);
  const branchStocks = inventoryState[normalizedBranch] || inventoryState[activeBranchId] || {};

  return products.map((product) => {
    const stockItem = branchStocks[product.id] || {
      productId: product.id,
      stock: 0,
      minAlertThreshold: 5,
      maxCapacity: 30,
    };
    const level = getStockStatusLevel(stockItem.stock, stockItem.minAlertThreshold);
    const status: BranchInventoryRow['status'] =
      level === 'Habis' ? 'Out of Stock' : level === 'Menipis' ? 'Low Stock' : 'In Stock';
    const restockNeeded = Math.max(0, stockItem.maxCapacity - stockItem.stock);

    return {
      productId: product.id,
      productName: product.name,
      category: product.category,
      stock: stockItem.stock,
      minAlertThreshold: stockItem.minAlertThreshold,
      maxCapacity: stockItem.maxCapacity,
      status,
      restockNeeded,
    };
  });
}

/**
 * Returns items needing restock (stock <= minAlertThreshold) for the printable restock sheet.
 */
export function buildRestockListItems(
  products: Product[],
  inventoryState: Record<string, Record<string, VariantStock>>,
  activeBranchId: string
): BranchInventoryRow[] {
  return getBranchInventoryRows(products, inventoryState, activeBranchId)
    .filter((row) => row.status !== 'In Stock')
    .sort((a, b) => a.stock - b.stock);
}

export function findOutletByBranchId(outlets: Outlet[], branchId: string): Outlet | undefined {
  const normalized = normalizeBranchId(branchId);
  return outlets.find((o) => normalizeBranchId(o.id) === normalized);
}

/**
 * Strictly filters courier stock dispatches targeted at the active branch only.
 */
export function filterDispatchesByBranch(
  dispatchLogs: StockDispatchLog[],
  activeBranchId: string
): StockDispatchLog[] {
  if (!activeBranchId) return [];
  return dispatchLogs.filter((log) => matchesBranch(log.targetOutletId, activeBranchId));
}

/**
 * Returns courier dispatches that have arrived ('Selesai & Diterima') for the active branch,
 * optionally excluding already acknowledged dispatch IDs.
 */
export function getArrivedDispatchesForBranch(
  dispatchLogs: StockDispatchLog[],
  activeBranchId: string,
  acknowledgedIds: string[] = []
): StockDispatchLog[] {
  const ackSet = new Set(acknowledgedIds);
  return filterDispatchesByBranch(dispatchLogs, activeBranchId).filter(
    (log) => log.status === 'Selesai & Diterima' && !ackSet.has(log.id)
  );
}

/**
 * Returns pending/active incoming stock dispatches/requests for the active branch
 * (excludes 'Selesai & Diterima', so confirmed stock requests are removed from pending list).
 */
export function getPendingDispatchesForBranch(
  dispatchLogs: StockDispatchLog[],
  activeBranchId: string
): StockDispatchLog[] {
  return filterDispatchesByBranch(dispatchLogs, activeBranchId).filter(
    (log) => log.status !== 'Selesai & Diterima'
  );
}

/**
 * Returns courier dispatches that have physically arrived at the outlet ('Tiba di Outlet')
 * and are awaiting outlet confirmation; automatically disappears once synced as 'Selesai & Diterima'.
 */
export function getCourierArrivedDispatchesForBranch(
  dispatchLogs: StockDispatchLog[],
  activeBranchId: string
): StockDispatchLog[] {
  return filterDispatchesByBranch(dispatchLogs, activeBranchId).filter(
    (log) => log.status === 'Tiba di Outlet'
  );
}

function normalizeVariantSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Finds an active in-transit dispatch (status !== 'Selesai & Diterima') matching a variant at a branch.
 */
export function findActiveDispatchForVariant(
  dispatchLogs: StockDispatchLog[],
  activeBranchId: string,
  productId: string,
  productName: string
): StockDispatchLog | undefined {
  const idSlug = normalizeVariantSlug(productId);
  const nameSlug = normalizeVariantSlug(productName);
  return getPendingDispatchesForBranch(dispatchLogs, activeBranchId).find((log) => {
    const logSlug = normalizeVariantSlug(log.productName);
    return logSlug === idSlug || logSlug === nameSlug;
  });
}

export interface KdsKanbanColumns {
  todo: DirectOrder[];
  cooking: DirectOrder[];
  done: DirectOrder[];
}

/**
 * Groups branch-filtered customer orders into To Do, Cooking, and Done columns for the Kitchen Display System.
 */
export function groupOrdersForKds(
  orders: DirectOrder[],
  activeBranchId: string
): KdsKanbanColumns {
  const branchOrders = filterOrdersByBranch(orders, activeBranchId);
  return {
    todo: branchOrders.filter((o) => o.status === 'PENDING_VERIFICATION' || o.status === 'Baru'),
    cooking: branchOrders.filter((o) => o.status === 'Diproses' || o.status === 'Siap'),
    done: branchOrders.filter((o) => o.status === 'COMPLETED' || o.status === 'Selesai'),
  };
}
