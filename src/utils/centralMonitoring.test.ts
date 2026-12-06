import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCrossBranchStockMatrix,
  buildCentralProductionSummary,
  getAvailableReportMonths,
  buildMonthlyReport,
  formatMonthlyReportCsv,
  extractYearMonth,
} from './centralMonitoring';
import { CHEESEHOLIC_PRODUCTS, CHEESEHOLIC_OUTLETS } from '../data/cheeseholicData';
import { INITIAL_OUTLET_STOCKS, INITIAL_DISPATCH_LOGS } from '../data/initialInventory';
import { INITIAL_DIRECT_ORDERS } from './orderManager';

test('buildCrossBranchStockMatrix aggregates all 5 branches and 12 variants accurately', () => {
  const matrix = buildCrossBranchStockMatrix(
    CHEESEHOLIC_PRODUCTS,
    CHEESEHOLIC_OUTLETS,
    INITIAL_OUTLET_STOCKS,
    INITIAL_DISPATCH_LOGS,
    INITIAL_DIRECT_ORDERS
  );

  assert.equal(matrix.branchSummaries.length, 5);
  assert.equal(matrix.productRows.length, 12);
  assert.ok(matrix.totalNetworkBoxes > 0);
  assert.ok(matrix.totalCriticalSlots > 0);

  const kedaton = matrix.branchSummaries.find((b) => b.branchId === 'kedaton');
  assert.ok(kedaton);
  assert.equal(kedaton.activeOrdersCount, 1);

  const pahoman = matrix.branchSummaries.find((b) => b.branchId === 'pahoman');
  assert.ok(pahoman);
  assert.equal(pahoman.inTransitDispatches, 1); // TRX-102 Dalam Perjalanan in initial seed
});

test('buildCentralProductionSummary counts dispatch statuses and KDS queues accurately', () => {
  const summary = buildCentralProductionSummary(INITIAL_DISPATCH_LOGS, INITIAL_DIRECT_ORDERS);
  assert.equal(summary.totalBatches, 3);
  assert.equal(summary.selesaiCount, 1);
  assert.equal(summary.dalamPerjalananCount, 1);
  assert.equal(summary.disiapkanCount, 1);
  assert.equal(summary.totalBoxesDispatched, 50);
  assert.equal(summary.totalBoxesInTransit, 30);
});

test('extractYearMonth and getAvailableReportMonths handle relative and YYYY-MM timestamps', () => {
  assert.equal(extractYearMonth('2026-10-15 12:00', '2026-11'), '2026-10');
  assert.equal(extractYearMonth('Baru saja (14:32 WIB)', '2026-11'), '2026-11');

  const months = getAvailableReportMonths(INITIAL_DIRECT_ORDERS, INITIAL_DISPATCH_LOGS, '2026-11');
  assert.ok(months.includes('2026-11'));
});

test('buildMonthlyReport calculates monthly KPIs, excludes cancelled orders, and generates CSV', () => {
  const sampleOrders = [
    ...INITIAL_DIRECT_ORDERS,
    {
      ...INITIAL_DIRECT_ORDERS[0],
      id: 'CH-CANCEL-1',
      status: 'Dibatalkan' as const,
      totalQty: 10,
      totalPrice: 250000,
    },
  ];

  const report = buildMonthlyReport(
    sampleOrders,
    INITIAL_OUTLET_STOCKS,
    INITIAL_DISPATCH_LOGS,
    CHEESEHOLIC_PRODUCTS,
    CHEESEHOLIC_OUTLETS,
    '2026-11',
    '2026-11'
  );

  assert.equal(report.monthLabel, 'November 2026');
  assert.equal(report.cancelledOrders, 1);
  assert.equal(report.totalBoxesSold, 6); // 3 + 2 + 1 from INITIAL_DIRECT_ORDERS, excluding cancelled
  assert.equal(report.totalRevenue, 150000);
  assert.equal(report.branchBreakdown.length, 5);
  assert.equal(report.productBreakdown.length, 12);
  assert.equal(report.totalDispatchedBoxes, 50);

  const csv = formatMonthlyReportCsv(report);
  assert.ok(csv.includes('Laporan Bulanan Cheeseholic,November 2026'));
  assert.ok(csv.includes('Total Omzet (IDR),150000'));
  assert.ok(csv.includes('Outlet Kedaton'));
});
