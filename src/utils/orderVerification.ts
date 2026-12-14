import { matchesBranch, normalizeBranchId, BRANCH_OPTIONS } from './branchFilter.ts';
import type { VariantStock } from './inventoryManager.ts';
import {
  type DirectOrder,
  type StockLogEntry,
  isOrderCancelled,
  isOrderCompleted,
  getBranchCode,
} from './orderManager.ts';

export type OrderVerificationState =
  | 'VALID_PENDING'
  | 'ALREADY_COMPLETED'
  | 'WRONG_BRANCH'
  | 'NOT_FOUND'
  | 'CANCELLED';

export interface OrderVerificationResult {
  state: OrderVerificationState;
  code: string;
  canConfirm: boolean;
  message: string;
  targetOutletId?: string;
  targetBranchName?: string;
  activeOutletId?: string;
  activeBranchName?: string;
  verifiedAt?: string | null;
  verifiedByName?: string | null;
  order?: DirectOrder;
}

export function normalizeOrderCodeInput(rawCode: string): string {
  return rawCode.trim().toUpperCase().replace(/\s+/g, '');
}

export function getBranchLabel(outletId: string, customMap?: Record<string, string>): string {
  const normalized = normalizeBranchId(outletId);
  if (customMap && customMap[normalized]) {
    return customMap[normalized];
  }
  const found = BRANCH_OPTIONS.find((b) => b.id === normalized);
  return found ? found.label : outletId;
}

export function formatVerificationTimestamp(value: string | null | undefined): string {
  if (!value) return 'waktu yang tercatat';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return `${parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })}, ${parsed.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })} WIB`;
}

export function evaluateOrderVerificationState(params: {
  rawCode: string;
  activeOutletId: string;
  order: DirectOrder | null | undefined;
  outletNameMap?: Record<string, string>;
}): OrderVerificationResult {
  const code = normalizeOrderCodeInput(params.rawCode);
  const activeOutletId = normalizeBranchId(params.activeOutletId);
  const activeBranchName = getBranchLabel(activeOutletId, params.outletNameMap);

  if (!code || !params.order) {
    return {
      state: 'NOT_FOUND',
      code,
      canConfirm: false,
      activeOutletId,
      activeBranchName,
      message:
        'Kode pesanan tidak ditemukan. Pastikan penulisan kode dari pembeli sudah benar.',
    };
  }

  const order = params.order;
  const orderOutletId = normalizeBranchId(order.outletId);

  // Strict Branch-Scoped Isolation: never leak customer/item PII across branches
  if (!activeOutletId || !matchesBranch(orderOutletId, activeOutletId)) {
    const targetBranchName =
      order.outletName || getBranchLabel(orderOutletId, params.outletNameMap);
    return {
      state: 'WRONG_BRANCH',
      code: order.orderCode || order.id,
      canConfirm: false,
      targetOutletId: orderOutletId,
      targetBranchName,
      activeOutletId,
      activeBranchName,
      message: `Kode pesanan ini terdaftar untuk cabang ${targetBranchName}, bukan cabang ${activeBranchName}`,
    };
  }

  if (isOrderCompleted(order.status)) {
    const formattedTime = formatVerificationTimestamp(order.verifiedAt);
    return {
      state: 'ALREADY_COMPLETED',
      code: order.orderCode || order.id,
      canConfirm: false,
      activeOutletId,
      activeBranchName,
      verifiedAt: order.verifiedAt ?? null,
      verifiedByName: order.verifiedByName ?? null,
      order,
      message: `Kode pesanan ini SUDAH DIVERIFIKASI dan selesai pada ${formattedTime}`,
    };
  }

  if (isOrderCancelled(order.status)) {
    return {
      state: 'CANCELLED',
      code: order.orderCode || order.id,
      canConfirm: false,
      activeOutletId,
      activeBranchName,
      message: 'Kode pesanan ini berstatus DIBATALKAN dan tidak dapat diambil.',
    };
  }

  return {
    state: 'VALID_PENDING',
    code: order.orderCode || order.id,
    canConfirm: true,
    activeOutletId,
    activeBranchName,
    order,
    message: `Pesanan valid untuk ${activeBranchName} (${getBranchCode(orderOutletId)}) dan siap diverifikasi.`,
  };
}

export interface AtomicMemoryVerifyOutput {
  ok: boolean;
  httpStatus: number;
  error?: string;
  order?: DirectOrder;
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  stockLogs: StockLogEntry[];
}

export function applyAtomicOrderVerificationInMemory(params: {
  rawCode: string;
  activeOutletId: string;
  staffUserId?: number | string | null;
  staffName: string;
  orders: DirectOrder[];
  inventory: Record<string, Record<string, VariantStock>>;
  stockLogs: StockLogEntry[];
  nowIso?: string;
}): AtomicMemoryVerifyOutput {
  const code = normalizeOrderCodeInput(params.rawCode);
  const activeOutletId = normalizeBranchId(params.activeOutletId);
  const targetIdx = params.orders.findIndex(
    (o) => normalizeOrderCodeInput(o.orderCode || o.id) === code
  );
  const targetOrder = targetIdx >= 0 ? params.orders[targetIdx] : null;

  const evaluation = evaluateOrderVerificationState({
    rawCode: code,
    activeOutletId,
    order: targetOrder,
  });

  if (evaluation.state === 'NOT_FOUND') {
    return {
      ok: false,
      httpStatus: 404,
      error: evaluation.message,
      orders: params.orders,
      inventory: params.inventory,
      stockLogs: params.stockLogs,
    };
  }

  if (evaluation.state === 'WRONG_BRANCH') {
    return {
      ok: false,
      httpStatus: 403,
      error: evaluation.message,
      orders: params.orders,
      inventory: params.inventory,
      stockLogs: params.stockLogs,
    };
  }

  if (evaluation.state === 'ALREADY_COMPLETED' || evaluation.state === 'CANCELLED') {
    return {
      ok: false,
      httpStatus: 409,
      error: evaluation.message,
      order: targetOrder ?? undefined,
      orders: params.orders,
      inventory: params.inventory,
      stockLogs: params.stockLogs,
    };
  }

  if (!targetOrder) {
    return {
      ok: false,
      httpStatus: 404,
      error: 'Kode pesanan tidak ditemukan.',
      orders: params.orders,
      inventory: params.inventory,
      stockLogs: params.stockLogs,
    };
  }

  const nextInventory: Record<string, Record<string, VariantStock>> = JSON.parse(
    JSON.stringify(params.inventory)
  );
  const branchStock = nextInventory[activeOutletId];

  // Validate sufficient stock before applying atomic commit
  if (branchStock) {
    for (const item of targetOrder.items) {
      const slot = branchStock[item.productId];
      if (slot && slot.stock < item.qty) {
        return {
          ok: false,
          httpStatus: 409,
          error: `Stok ${item.productName} di cabang tidak mencukupi (tersisa ${slot.stock} box, dibutuhkan ${item.qty} box).`,
          orders: params.orders,
          inventory: params.inventory,
          stockLogs: params.stockLogs,
        };
      }
    }
  }

  const verifiedAt = params.nowIso || new Date().toISOString();
  const nextLogs = [...params.stockLogs];
  const createdAt = verifiedAt;

  if (branchStock) {
    for (const item of targetOrder.items) {
      const slot = branchStock[item.productId];
      if (slot) {
        slot.stock = Math.max(0, slot.stock - item.qty);
      }
      nextLogs.unshift({
        id: `SL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        outletId: activeOutletId,
        productId: item.productId,
        productName: item.productName,
        orderId: targetOrder.id,
        changeAmount: -item.qty,
        reason: 'ORDER_VERIFIED',
        note: `Verifikasi pesanan ${targetOrder.orderCode || targetOrder.id}`,
        createdByName: params.staffName,
        createdAt,
      });
    }
  }

  const verifiedOrder: DirectOrder = {
    ...targetOrder,
    orderCode: targetOrder.orderCode || targetOrder.id,
    status: 'COMPLETED',
    paymentStatus: targetOrder.paymentMethod === 'Tunai' || targetOrder.paymentMethod === 'Tunai di Outlet' ? 'Lunas' : targetOrder.paymentStatus,
    readByOutlet: true,
    verifiedBy: params.staffUserId ?? params.staffName,
    verifiedByName: params.staffName,
    verifiedAt,
  };

  const nextOrders = params.orders.map((o, idx) => (idx === targetIdx ? verifiedOrder : o));

  return {
    ok: true,
    httpStatus: 200,
    order: verifiedOrder,
    orders: nextOrders,
    inventory: nextInventory,
    stockLogs: nextLogs,
  };
}
