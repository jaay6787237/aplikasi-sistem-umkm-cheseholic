import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReceiptData, getReceiptFilename } from './receiptGenerator.ts';
import { type DirectOrder } from './orderManager.ts';

test('getReceiptFilename sanitizes order code into safe PNG filename', () => {
  assert.equal(getReceiptFilename('CH-KDT-8921'), 'Struk-Cheeseholic-CH-KDT-8921.png');
  assert.equal(getReceiptFilename(' ch-phm/102 '), 'Struk-Cheeseholic-CH-PHM-102.png');
  assert.equal(getReceiptFilename(''), 'Struk-Cheeseholic-PESANAN.png');
});

test('buildReceiptData formats outlet, ojol delivery, payment, and line items cleanly', () => {
  const order: DirectOrder = {
    id: 'CH-KDT-8921',
    orderCode: 'CH-KDT-8921',
    createdAt: 'Hari ini (14:32 WIB)',
    outletId: 'kedaton',
    outletName: 'Outlet Kedaton',
    customerName: 'Anisa Rahma',
    customerPhone: '0812-7890-4321',
    deliveryMode: 'delivery',
    address: 'Jl. ZA Pagar Alam No. 12',
    paymentMethod: 'QRIS',
    paymentStatus: 'Menunggu Verifikasi',
    items: [
      {
        productId: 'lotus-biscoff',
        productName: 'Lotus Biscoff',
        qty: 2,
        price: 25000,
        subtotal: 50000,
      },
      {
        productId: 'choco-cheese',
        productName: 'Choco Cheese',
        qty: 1,
        price: 25000,
        subtotal: 25000,
      },
    ],
    totalQty: 3,
    totalPrice: 75000,
    status: 'PENDING_VERIFICATION',
    readByOutlet: false,
  };

  const data = buildReceiptData(order);
  assert.equal(data.orderCode, 'CH-KDT-8921');
  assert.equal(data.outletName, 'Outlet Kedaton');
  assert.equal(data.deliveryLabel, 'Antar dengan Ojol');
  assert.equal(data.address, 'Jl. ZA Pagar Alam No. 12');
  assert.equal(data.customerLabel, 'Anisa Rahma (0812-7890-4321)');
  assert.equal(data.items.length, 2);
  assert.equal(data.items[0].label, '2× Lotus Biscoff');
  assert.match(data.items[0].subtotalText, /50\.000/);
  assert.match(data.totalPriceText, /75\.000/);
});
