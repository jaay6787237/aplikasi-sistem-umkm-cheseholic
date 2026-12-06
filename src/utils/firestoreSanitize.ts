import { DirectOrder, OrderStatus } from './orderManager';
import { StockDispatchLog } from './inventoryManager';

/**
 * Strip undefined fields recursively so Firestore setDoc never rejects
 * with "Unsupported field value: undefined".
 */
export function cleanForFirestore<T>(obj: T): T {
  if (obj === undefined) return null as T;
  if (obj === null) return null as T;
  if (Array.isArray(obj)) {
    return obj.map(cleanForFirestore) as T;
  }
  if (typeof obj === 'object') {
    const clean: Record<string, unknown> = {};
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      const val = (obj as Record<string, unknown>)[key];
      if (val !== undefined) {
        clean[key] = cleanForFirestore(val);
      }
    }
    return clean as T;
  }
  return obj;
}

export function buildOrderFirestorePayload(
  order: DirectOrder,
  overrideStatus?: OrderStatus,
  updatedAt: string = new Date().toISOString()
): Record<string, unknown> {
  return cleanForFirestore({
    ...order,
    status: overrideStatus ?? order.status,
    notes: order.notes || '',
    address: order.address || '',
    updatedAt,
  }) as unknown as Record<string, unknown>;
}

export function buildDispatchFirestorePayload(
  log: StockDispatchLog,
  overrideStatus?: StockDispatchLog['status'],
  updatedAt: string = new Date().toISOString()
): Record<string, unknown> {
  return cleanForFirestore({
    ...log,
    status: overrideStatus ?? log.status,
    notes: log.notes || '',
    courierPhone: log.courierPhone || '',
    updatedAt,
  }) as unknown as Record<string, unknown>;
}
