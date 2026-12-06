import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanForFirestore,
  buildOrderFirestorePayload,
  buildDispatchFirestorePayload,
} from './firestoreSanitize';
import { DirectOrder } from './orderManager';
import { StockDispatchLog } from './inventoryManager';

test('cleanForFirestore removes undefined object keys and normalizes array undefined entries', () => {
  const input = {
    id: 'CH-4733',
    notes: undefined,
    items: [{ productId: 'lotus-biscoff', image: undefined }, undefined],
  };
  const cleaned = cleanForFirestore(input) as Record<string, unknown>;
  assert.equal('notes' in cleaned, false);
  const items = cleaned.items as Array<Record<string, unknown> | null>;
  assert.equal(items.length, 2);
  assert.equal('image' in (items[0] as Record<string, unknown>), false);
  assert.equal(items[1], null);
});

test('buildOrderFirestorePayload builds full create payload for missing Firestore order (CH-4733 scenario)', () => {
  const order: DirectOrder = {
    id: 'CH-4733',
    createdAt: 'Hari ini (15:58 WIB)',
    outletId: 'kedaton',
    outletName: 'Outlet Kedaton',
    customerName: 'Dimas Pratama',
    customerPhone: '0812-7788-9900',
    deliveryMode: 'delivery',
    address: 'Jl. Teuku Umar No. 45, Kedaton',
    paymentMethod: 'QRIS',
    paymentStatus: 'Lunas',
    items: [
      {
        productId: 'lotus-biscoff',
        productName: 'Lotus Biscoff',
        qty: 2,
        price: 25000,
        subtotal: 50000,
      },
    ],
    totalQty: 2,
    totalPrice: 50000,
    status: 'Baru',
    readByOutlet: false,
  };

  const payload = buildOrderFirestorePayload(order, 'Diproses', '2026-11-12T10:00:00.000Z');
  assert.equal(payload.id, 'CH-4733');
  assert.equal(payload.outletId, 'kedaton');
  assert.equal(payload.customerName, 'Dimas Pratama');
  assert.equal(payload.totalQty, 2);
  assert.equal(payload.totalPrice, 50000);
  assert.equal(payload.status, 'Diproses');
  assert.equal(payload.notes, '');
  assert.equal(payload.updatedAt, '2026-11-12T10:00:00.000Z');

  const cancelled = buildOrderFirestorePayload(order, 'Dibatalkan', '2026-11-12T10:05:00.000Z');
  assert.equal(cancelled.status, 'Dibatalkan');
});

test('buildDispatchFirestorePayload defaults optional fields cleanly', () => {
  const log: StockDispatchLog = {
    id: 'DSP-101',
    timestamp: '14:00 WIB',
    fromOutletOrKitchen: 'Central Kitchen Kedaton',
    targetOutletId: 'kedaton',
    targetOutletName: 'Outlet Kedaton',
    productName: 'Lotus Biscoff',
    quantity: 20,
    courierName: 'Kurir A',
    courierPhone: '',
    status: 'Disiapkan',
  };

  const payload = buildDispatchFirestorePayload(log, 'Dalam Perjalanan', '2026-11-12T10:10:00.000Z');
  assert.equal(payload.id, 'DSP-101');
  assert.equal(payload.status, 'Dalam Perjalanan');
  assert.equal(payload.notes, '');
  assert.equal(payload.courierPhone, '');
  assert.equal(payload.quantity, 20);
});
