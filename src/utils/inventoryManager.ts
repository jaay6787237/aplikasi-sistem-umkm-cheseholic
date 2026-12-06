export interface VariantStock {
  productId: string;
  stock: number; // Current available box count
  minAlertThreshold: number; // e.g. 5 boxes triggers "Low" alert
  maxCapacity: number; // e.g. 30 boxes capacity per outlet
}

export interface OutletInventory {
  outletId: string;
  stocks: Record<string, VariantStock>;
}

export type DispatchStatus =
  | 'Disiapkan'
  | 'Dalam Perjalanan'
  | 'Tiba di Outlet'
  | 'Selesai & Diterima';

export interface StockDispatchLog {
  id: string;
  timestamp: string;
  productName: string;
  quantity: number;
  fromOutletOrKitchen: string;
  targetOutletId: string;
  targetOutletName: string;
  courierName: string;
  courierPhone: string;
  status: DispatchStatus;
  notes?: string;
}

export function getStockStatusLevel(count: number, threshold: number): 'Melimpah' | 'Menipis' | 'Habis' {
  if (count <= 0) return 'Habis';
  if (count <= threshold) return 'Menipis';
  return 'Melimpah';
}

export function calculateOutletTotalStock(stocks: Record<string, VariantStock>): number {
  return Object.values(stocks).reduce((sum, item) => sum + item.stock, 0);
}

export function calculateLowStockAlertCount(stocks: Record<string, VariantStock>): number {
  return Object.values(stocks).filter(
    (item) => getStockStatusLevel(item.stock, item.minAlertThreshold) !== 'Melimpah'
  ).length;
}

function normalizeProductKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeOutletKey(value: string): string {
  const trimmed = value.trim().toLowerCase();
  return trimmed === 'uin' ? 'uin-sukarame' : trimmed;
}

export function dispatchStockTransfer(
  currentStocks: Record<string, Record<string, VariantStock>>,
  dispatch: StockDispatchLog
): {
  updatedStocks: Record<string, Record<string, VariantStock>>;
  success: boolean;
  message: string;
} {
  const { targetOutletId, productName, quantity, status } = dispatch;

  if (quantity <= 0) {
    return {
      updatedStocks: currentStocks,
      success: false,
      message: 'Jumlah pengiriman harus lebih dari 0 box',
    };
  }

  const normalizedOutletId = normalizeOutletKey(targetOutletId);
  const outletKey = currentStocks[targetOutletId]
    ? targetOutletId
    : currentStocks[normalizedOutletId]
    ? normalizedOutletId
    : undefined;
  const outletStocks = outletKey ? currentStocks[outletKey] : undefined;

  if (!outletKey || !outletStocks) {
    return {
      updatedStocks: currentStocks,
      success: false,
      message: 'Cabang outlet tidak ditemukan',
    };
  }

  const normalizedTarget = normalizeProductKey(productName);

  // Find product key by matching exact key, productId, or normalized display name (e.g. "Lotus Biscoff" -> "lotus-biscoff")
  const pKey = Object.keys(outletStocks).find(
    (key) =>
      key === productName ||
      outletStocks[key].productId === productName ||
      normalizeProductKey(key) === normalizedTarget ||
      normalizeProductKey(outletStocks[key].productId) === normalizedTarget
  );

  if (!pKey) {
    return {
      updatedStocks: currentStocks,
      success: false,
      message: `Varian ${productName} tidak ditemukan di outlet ini`,
    };
  }

  // If status is Selesai & Diterima, update actual stock
  const newStocks = JSON.parse(JSON.stringify(currentStocks));
  if (status === 'Selesai & Diterima') {
    newStocks[outletKey][pKey].stock += quantity;
  }

  return {
    updatedStocks: newStocks,
    success: true,
    message: `Pengiriman ${quantity} box ${productName} berhasil dicatat dengan status ${status}`,
  };
}
