import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBranchId,
  matchesBranch,
  canCheckoutWithBranch,
  filterOrdersByBranch,
  getBranchInventoryRows,
  buildRestockListItems,
  filterDispatchesByBranch,
  getArrivedDispatchesForBranch,
  getPendingDispatchesForBranch,
  getCourierArrivedDispatchesForBranch,
  findActiveDispatchForVariant,
  groupOrdersForKds,
} from './branchFilter';
import { CHEESEHOLIC_PRODUCTS } from '../data/cheeseholicData';
import { INITIAL_OUTLET_STOCKS, INITIAL_DISPATCH_LOGS } from '../data/initialInventory';
import { INITIAL_DIRECT_ORDERS } from './orderManager';

test('normalizeBranchId maps legacy uin to uin-sukarame', () => {
  assert.equal(normalizeBranchId('uin'), 'uin-sukarame');
  assert.equal(normalizeBranchId('uin-sukarame'), 'uin-sukarame');
  assert.equal(normalizeBranchId('kedaton'), 'kedaton');
  assert.equal(normalizeBranchId(''), '');
});

test('canCheckoutWithBranch enforces branch selection and non-empty cart', () => {
  const validCart = { 'lotus-biscoff': 2 };
  const emptyCart = {};

  assert.equal(canCheckoutWithBranch(validCart, ''), false);
  assert.equal(canCheckoutWithBranch(validCart, 'invalid-branch'), false);
  assert.equal(canCheckoutWithBranch(emptyCart, 'kedaton'), false);
  assert.equal(canCheckoutWithBranch(validCart, 'kedaton'), true);
  assert.equal(canCheckoutWithBranch(validCart, 'uin'), true);
  assert.equal(canCheckoutWithBranch(validCart, 'navara'), true);
});

test('filterOrdersByBranch returns strictly orders matching the active branch', () => {
  const kedatonOrders = filterOrdersByBranch(INITIAL_DIRECT_ORDERS, 'kedaton');
  assert.equal(kedatonOrders.length, 1);
  assert.equal(kedatonOrders[0].id, 'CH-8921');

  const uinOrders = filterOrdersByBranch(INITIAL_DIRECT_ORDERS, 'uin-sukarame');
  assert.equal(uinOrders.length, 1);
  assert.equal(uinOrders[0].id, 'CH-8915');
  assert.ok(matchesBranch('uin', 'uin-sukarame'));

  const navaraOrders = filterOrdersByBranch(INITIAL_DIRECT_ORDERS, 'navara');
  assert.equal(navaraOrders.length, 0);
});

test('getBranchInventoryRows & buildRestockListItems scope inventory to active branch', () => {
  const pahomanRows = getBranchInventoryRows(CHEESEHOLIC_PRODUCTS, INITIAL_OUTLET_STOCKS, 'pahoman');
  assert.equal(pahomanRows.length, CHEESEHOLIC_PRODUCTS.length);

  const chocoCrunchy = pahomanRows.find((r) => r.productId === 'choco-crunchy');
  assert.ok(chocoCrunchy);
  assert.equal(chocoCrunchy.stock, 0);
  assert.equal(chocoCrunchy.status, 'Out of Stock');
  assert.equal(chocoCrunchy.restockNeeded, 25);

  const restockItems = buildRestockListItems(CHEESEHOLIC_PRODUCTS, INITIAL_OUTLET_STOCKS, 'pahoman');
  assert.ok(restockItems.length >= 4);
  assert.ok(restockItems.every((item) => item.stock <= item.minAlertThreshold));
  assert.equal(restockItems[0].stock, 0);
});

test('filterDispatchesByBranch & getArrivedDispatchesForBranch scope courier arrivals strictly to branch', () => {
  const kedatonDispatches = filterDispatchesByBranch(INITIAL_DISPATCH_LOGS, 'kedaton');
  assert.equal(kedatonDispatches.length, 1);
  assert.equal(kedatonDispatches[0].id, 'TRX-101');

  const kedatonArrived = getArrivedDispatchesForBranch(INITIAL_DISPATCH_LOGS, 'kedaton');
  assert.equal(kedatonArrived.length, 1);
  assert.equal(kedatonArrived[0].status, 'Selesai & Diterima');

  const kedatonAfterAck = getArrivedDispatchesForBranch(INITIAL_DISPATCH_LOGS, 'kedaton', ['TRX-101']);
  assert.equal(kedatonAfterAck.length, 0);

  const pahomanArrived = getArrivedDispatchesForBranch(INITIAL_DISPATCH_LOGS, 'pahoman');
  assert.equal(pahomanArrived.length, 0);

  const pahomanDispatches = filterDispatchesByBranch(INITIAL_DISPATCH_LOGS, 'pahoman');
  assert.equal(pahomanDispatches.length, 1);
  assert.equal(pahomanDispatches[0].status, 'Dalam Perjalanan');

  const kedatonPending = getPendingDispatchesForBranch(INITIAL_DISPATCH_LOGS, 'kedaton');
  assert.equal(kedatonPending.length, 0);

  const pahomanPending = getPendingDispatchesForBranch(INITIAL_DISPATCH_LOGS, 'pahoman');
  assert.equal(pahomanPending.length, 1);
  assert.equal(pahomanPending[0].id, 'TRX-102');

  const afterCourierArrived = INITIAL_DISPATCH_LOGS.map((l) =>
    l.id === 'TRX-102' ? { ...l, status: 'Tiba di Outlet' as const } : l
  );
  const pahomanArrivedPending = getPendingDispatchesForBranch(afterCourierArrived, 'pahoman');
  assert.equal(pahomanArrivedPending.length, 1);
  assert.equal(pahomanArrivedPending[0].status, 'Tiba di Outlet');

  const afterConfirm = INITIAL_DISPATCH_LOGS.map((l) =>
    l.id === 'TRX-102' ? { ...l, status: 'Selesai & Diterima' as const } : l
  );
  assert.equal(getPendingDispatchesForBranch(afterConfirm, 'pahoman').length, 0);
  assert.equal(getCourierArrivedDispatchesForBranch(afterCourierArrived, 'pahoman').length, 1);
  assert.equal(getCourierArrivedDispatchesForBranch(afterConfirm, 'pahoman').length, 0);

  // Active variant dispatch clears automatically once confirmed received
  const activeMatch = findActiveDispatchForVariant(
    afterCourierArrived,
    'pahoman',
    'choco-crunchy',
    'Choco Crunchy'
  );
  assert.equal(activeMatch?.id, 'TRX-102');
  assert.equal(
    findActiveDispatchForVariant(afterConfirm, 'pahoman', 'choco-crunchy', 'Choco Crunchy'),
    undefined
  );
});

test('groupOrdersForKds strictly scopes Kanban columns (To Do, Cooking, Done) to active branch', () => {
  const kedatonKds = groupOrdersForKds(INITIAL_DIRECT_ORDERS, 'kedaton');
  assert.equal(kedatonKds.todo.length, 1);
  assert.equal(kedatonKds.cooking.length, 0);
  assert.equal(kedatonKds.done.length, 0);
  assert.equal(kedatonKds.todo[0].id, 'CH-8921');

  const pahomanKds = groupOrdersForKds(INITIAL_DIRECT_ORDERS, 'pahoman');
  assert.equal(pahomanKds.todo.length, 0);
  assert.equal(pahomanKds.cooking.length, 1);
  assert.equal(pahomanKds.cooking[0].id, 'CH-8919');

  const uinKds = groupOrdersForKds(INITIAL_DIRECT_ORDERS, 'uin-sukarame');
  assert.equal(uinKds.cooking.length, 1);
  assert.equal(uinKds.cooking[0].id, 'CH-8915');
});
