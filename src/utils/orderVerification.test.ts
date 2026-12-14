import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateBranchOrderCode,
  getBranchCode,
  INITIAL_DIRECT_ORDERS,
  type DirectOrder,
} from './orderManager.ts';
import {
  normalizeOrderCodeInput,
  evaluateOrderVerificationState,
  applyAtomicOrderVerificationInMemory,
} from './orderVerification.ts';
import { INITIAL_OUTLET_STOCKS } from '../data/initialInventory.ts';

test('generateBranchOrderCode creates branch-prefixed order codes for all 5 outlets', () => {
  assert.equal(getBranchCode('kedaton'), 'KDT');
  assert.equal(getBranchCode('pahoman'), 'PHM');
  assert.equal(getBranchCode('uin-sukarame'), 'UIN');
  assert.equal(getBranchCode('uin'), 'UIN');
  assert.equal(getBranchCode('korpri'), 'KPR');
  assert.equal(getBranchCode('navara'), 'NVR');

  assert.equal(generateBranchOrderCode('kedaton', 4829), 'CH-KDT-4829');
  assert.equal(generateBranchOrderCode('uin-sukarame', 7391), 'CH-UIN-7391');
  assert.match(generateBranchOrderCode('navara'), /^CH-NVR-\d{4}$/);
  assert.equal(normalizeOrderCodeInput(' ch-uin-7391 '), 'CH-UIN-7391');
});

test('evaluateOrderVerificationState handles all 4 verification outcomes strictly', () => {
  const kedatonPending = INITIAL_DIRECT_ORDERS.find((o) => o.id === 'CH-KDT-8921')!;
  const uinCompleted = INITIAL_DIRECT_ORDERS.find((o) => o.id === 'CH-UIN-8915')!;

  // 1. VALID_PENDING on matching branch
  const valid = evaluateOrderVerificationState({
    rawCode: 'ch-kdt-8921',
    activeOutletId: 'kedaton',
    order: kedatonPending,
  });
  assert.equal(valid.state, 'VALID_PENDING');
  assert.equal(valid.canConfirm, true);
  assert.equal(valid.order?.customerName, 'Anisa Rahma');

  // 2. WRONG_BRANCH hides customer/order PII and identifies target & active branch
  const wrongBranch = evaluateOrderVerificationState({
    rawCode: 'CH-KDT-8921',
    activeOutletId: 'pahoman',
    order: kedatonPending,
  });
  assert.equal(wrongBranch.state, 'WRONG_BRANCH');
  assert.equal(wrongBranch.canConfirm, false);
  assert.equal(wrongBranch.order, undefined);
  assert.ok(wrongBranch.message.includes('Outlet Kedaton'));
  assert.ok(wrongBranch.message.includes('Outlet Pahoman'));

  // 3. ALREADY_COMPLETED disables confirmation and includes verification timestamp notice
  const alreadyDone = evaluateOrderVerificationState({
    rawCode: 'CH-UIN-8915',
    activeOutletId: 'uin-sukarame',
    order: uinCompleted,
  });
  assert.equal(alreadyDone.state, 'ALREADY_COMPLETED');
  assert.equal(alreadyDone.canConfirm, false);
  assert.ok(alreadyDone.message.includes('SUDAH DIVERIFIKASI'));

  // 4. NOT_FOUND
  const missing = evaluateOrderVerificationState({
    rawCode: 'CH-KDT-0000',
    activeOutletId: 'kedaton',
    order: null,
  });
  assert.equal(missing.state, 'NOT_FOUND');
  assert.equal(missing.canConfirm, false);
  assert.ok(missing.message.includes('tidak ditemukan'));
});

test('applyAtomicOrderVerificationInMemory transitions status, deducts branch stock, writes stock_logs, and prevents double verify', () => {
  const initialOrders: DirectOrder[] = JSON.parse(JSON.stringify(INITIAL_DIRECT_ORDERS));
  const beforeLotus = INITIAL_OUTLET_STOCKS.kedaton['lotus-biscoff'].stock;
  const beforeChoco = INITIAL_OUTLET_STOCKS.kedaton['choco-cheese'].stock;

  // Cross-branch attempt must fail with 403 and keep stock intact
  const blocked = applyAtomicOrderVerificationInMemory({
    rawCode: 'CH-KDT-8921',
    activeOutletId: 'korpri',
    staffUserId: 5,
    staffName: 'Outlet Korpri',
    orders: initialOrders,
    inventory: INITIAL_OUTLET_STOCKS,
    stockLogs: [],
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.httpStatus, 403);
  assert.equal(blocked.inventory.kedaton['lotus-biscoff'].stock, beforeLotus);

  // Valid branch verification succeeds atomically
  const verified = applyAtomicOrderVerificationInMemory({
    rawCode: 'CH-KDT-8921',
    activeOutletId: 'kedaton',
    staffUserId: 3,
    staffName: 'Outlet Kedaton',
    orders: initialOrders,
    inventory: INITIAL_OUTLET_STOCKS,
    stockLogs: [],
    nowIso: '2026-11-12T15:00:00.000Z',
  });
  assert.equal(verified.ok, true);
  assert.equal(verified.httpStatus, 200);
  assert.equal(verified.order?.status, 'COMPLETED');
  assert.equal(verified.order?.verifiedBy, 3);
  assert.equal(verified.order?.verifiedAt, '2026-11-12T15:00:00.000Z');
  assert.equal(verified.inventory.kedaton['lotus-biscoff'].stock, beforeLotus - 2);
  assert.equal(verified.inventory.kedaton['choco-cheese'].stock, beforeChoco - 1);
  assert.equal(verified.stockLogs.length, 2);
  assert.equal(verified.stockLogs[0].reason, 'ORDER_VERIFIED');
  assert.equal(verified.stockLogs[0].changeAmount < 0, true);

  // Re-verifying same order must fail with 409 and NOT double-deduct stock
  const doubleAttempt = applyAtomicOrderVerificationInMemory({
    rawCode: 'CH-KDT-8921',
    activeOutletId: 'kedaton',
    staffUserId: 3,
    staffName: 'Outlet Kedaton',
    orders: verified.orders,
    inventory: verified.inventory,
    stockLogs: verified.stockLogs,
  });
  assert.equal(doubleAttempt.ok, false);
  assert.equal(doubleAttempt.httpStatus, 409);
  assert.equal(doubleAttempt.inventory.kedaton['lotus-biscoff'].stock, beforeLotus - 2);
});
