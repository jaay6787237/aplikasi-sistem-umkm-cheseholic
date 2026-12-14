import { Product, Outlet } from './orderCalculator';
import { VariantStock, StockDispatchLog, getStockStatusLevel } from './inventoryManager';
import { DirectOrder } from './orderManager';
import { BRANCH_OPTIONS, matchesBranch, normalizeBranchId } from './branchFilter';

export interface BranchStockSummary {
  branchId: string;
  shortName: string;
  label: string;
  totalBoxes: number;
  totalCapacity: number;
  fillPercent: number;
  lowStockCount: number;
  outOfStockCount: number;
  inTransitDispatches: number;
  activeOrdersCount: number;
}

export interface MatrixProductRow {
  productId: string;
  productName: string;
  category: string;
  perBranch: Record<
    string,
    {
      stock: number;
      minAlertThreshold: number;
      maxCapacity: number;
      status: 'Melimpah' | 'Menipis' | 'Habis';
    }
  >;
  totalNetworkStock: number;
  branchesNeedingRestock: number;
}

export interface CrossBranchStockMatrix {
  branchSummaries: BranchStockSummary[];
  productRows: MatrixProductRow[];
  totalNetworkBoxes: number;
  totalCriticalSlots: number;
}

export interface CentralProductionSummary {
  disiapkanCount: number;
  dalamPerjalananCount: number;
  tibaDiOutletCount: number;
  selesaiCount: number;
  totalBatches: number;
  totalBoxesDispatched: number;
  totalBoxesInTransit: number;
  kdsTodoCount: number;
  kdsCookingCount: number;
  kdsDoneCount: number;
}

export interface MonthlyBranchBreakdown {
  branchId: string;
  branchName: string;
  ordersCount: number;
  boxesSold: number;
  revenue: number;
  currentStock: number;
  lowStockVariants: number;
  restockBoxesReceived: number;
}

export interface MonthlyProductBreakdown {
  productId: string;
  productName: string;
  category: string;
  boxesSold: number;
  revenue: number;
  networkStock: number;
  sharePercent: number;
}

export interface MonthlyReportData {
  monthKey: string;
  monthLabel: string;
  totalRevenue: number;
  totalBoxesSold: number;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  totalDispatchedBoxes: number;
  deliveredDispatches: number;
  inTransitDispatches: number;
  branchBreakdown: MonthlyBranchBreakdown[];
  productBreakdown: MonthlyProductBreakdown[];
  dispatchesInMonth: StockDispatchLog[];
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'Semua Periode';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const monthName = MONTH_NAMES_ID[monthIdx] || match[2];
  return `${monthName} ${year}`;
}

/**
 * Extracts YYYY-MM from ISO or YYYY-MM-DD timestamps; maps relative labels ("Hari ini", "Today", "Baru saja")
 * to fallbackMonthKey.
 */
export function extractYearMonth(dateStr: string | undefined, fallbackMonthKey = '2026-11'): string {
  if (!dateStr) return fallbackMonthKey;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4}-\d{2})/.exec(trimmed);
  if (isoMatch) return isoMatch[1];
  return fallbackMonthKey;
}

export function buildCrossBranchStockMatrix(
  products: Product[],
  outlets: Outlet[],
  inventoryState: Record<string, Record<string, VariantStock>>,
  dispatchLogs: StockDispatchLog[],
  orders: DirectOrder[]
): CrossBranchStockMatrix {
  const branchList = BRANCH_OPTIONS.map((b) => {
    const matchedOutlet = outlets.find((o) => matchesBranch(o.id, b.id));
    return {
      id: b.id,
      shortName: b.shortName,
      label: matchedOutlet?.name || b.label,
    };
  });

  const branchSummaries: BranchStockSummary[] = branchList.map((branch) => {
    const branchStocks = inventoryState[branch.id] || {};
    let totalBoxes = 0;
    let totalCapacity = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    products.forEach((product) => {
      const v = branchStocks[product.id] || {
        productId: product.id,
        stock: 0,
        minAlertThreshold: 5,
        maxCapacity: 30,
      };
      totalBoxes += v.stock;
      totalCapacity += v.maxCapacity;
      const lvl = getStockStatusLevel(v.stock, v.minAlertThreshold);
      if (lvl === 'Habis') outOfStockCount += 1;
      else if (lvl === 'Menipis') lowStockCount += 1;
    });

    const inTransitDispatches = dispatchLogs.filter(
      (log) => matchesBranch(log.targetOutletId, branch.id) && log.status !== 'Selesai & Diterima'
    ).length;

    const activeOrdersCount = orders.filter(
      (o) =>
        matchesBranch(o.outletId, branch.id) &&
        o.status !== 'COMPLETED' &&
        o.status !== 'Selesai' &&
        o.status !== 'CANCELLED' &&
        o.status !== 'Dibatalkan'
    ).length;

    const fillPercent = totalCapacity > 0 ? Math.min(100, Math.round((totalBoxes / totalCapacity) * 100)) : 0;

    return {
      branchId: branch.id,
      shortName: branch.shortName,
      label: branch.label,
      totalBoxes,
      totalCapacity,
      fillPercent,
      lowStockCount,
      outOfStockCount,
      inTransitDispatches,
      activeOrdersCount,
    };
  });

  let totalNetworkBoxes = 0;
  let totalCriticalSlots = 0;

  const productRows: MatrixProductRow[] = products.map((product) => {
    const perBranch: MatrixProductRow['perBranch'] = {};
    let rowTotal = 0;
    let criticalBranches = 0;

    branchList.forEach((branch) => {
      const branchStocks = inventoryState[branch.id] || {};
      const v = branchStocks[product.id] || {
        productId: product.id,
        stock: 0,
        minAlertThreshold: 5,
        maxCapacity: 30,
      };
      const status = getStockStatusLevel(v.stock, v.minAlertThreshold);
      if (status !== 'Melimpah') {
        criticalBranches += 1;
        totalCriticalSlots += 1;
      }
      rowTotal += v.stock;
      perBranch[branch.id] = {
        stock: v.stock,
        minAlertThreshold: v.minAlertThreshold,
        maxCapacity: v.maxCapacity,
        status,
      };
    });

    totalNetworkBoxes += rowTotal;

    return {
      productId: product.id,
      productName: product.name,
      category: product.category,
      perBranch,
      totalNetworkStock: rowTotal,
      branchesNeedingRestock: criticalBranches,
    };
  });

  return {
    branchSummaries,
    productRows,
    totalNetworkBoxes,
    totalCriticalSlots,
  };
}

export function buildCentralProductionSummary(
  dispatchLogs: StockDispatchLog[],
  orders: DirectOrder[]
): CentralProductionSummary {
  let disiapkanCount = 0;
  let dalamPerjalananCount = 0;
  let tibaDiOutletCount = 0;
  let selesaiCount = 0;
  let totalBoxesDispatched = 0;
  let totalBoxesInTransit = 0;

  dispatchLogs.forEach((log) => {
    totalBoxesDispatched += log.quantity;
    if (log.status === 'Disiapkan') {
      disiapkanCount += 1;
      totalBoxesInTransit += log.quantity;
    } else if (log.status === 'Dalam Perjalanan') {
      dalamPerjalananCount += 1;
      totalBoxesInTransit += log.quantity;
    } else if (log.status === 'Tiba di Outlet') {
      tibaDiOutletCount += 1;
      totalBoxesInTransit += log.quantity;
    } else if (log.status === 'Selesai & Diterima') {
      selesaiCount += 1;
    }
  });

  const kdsTodoCount = orders.filter(
    (o) => o.status === 'PENDING_VERIFICATION' || o.status === 'Baru'
  ).length;
  const kdsCookingCount = orders.filter((o) => o.status === 'Diproses' || o.status === 'Siap').length;
  const kdsDoneCount = orders.filter((o) => o.status === 'COMPLETED' || o.status === 'Selesai').length;

  return {
    disiapkanCount,
    dalamPerjalananCount,
    tibaDiOutletCount,
    selesaiCount,
    totalBatches: dispatchLogs.length,
    totalBoxesDispatched,
    totalBoxesInTransit,
    kdsTodoCount,
    kdsCookingCount,
    kdsDoneCount,
  };
}

export function getAvailableReportMonths(
  orders: DirectOrder[],
  dispatchLogs: StockDispatchLog[],
  defaultMonthKey = '2026-11'
): string[] {
  const monthSet = new Set<string>([defaultMonthKey]);
  orders.forEach((o) => monthSet.add(extractYearMonth(o.createdAt, defaultMonthKey)));
  dispatchLogs.forEach((d) => monthSet.add(extractYearMonth(d.timestamp, defaultMonthKey)));
  return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
}

export function buildMonthlyReport(
  orders: DirectOrder[],
  inventoryState: Record<string, Record<string, VariantStock>>,
  dispatchLogs: StockDispatchLog[],
  products: Product[],
  outlets: Outlet[],
  monthKey: string,
  fallbackMonthKey = '2026-11'
): MonthlyReportData {
  const isAll = monthKey === 'all';
  const filteredOrders = isAll
    ? orders
    : orders.filter((o) => extractYearMonth(o.createdAt, fallbackMonthKey) === monthKey);
  const filteredDispatches = isAll
    ? dispatchLogs
    : dispatchLogs.filter((d) => extractYearMonth(d.timestamp, fallbackMonthKey) === monthKey);

  const isCancelled = (status: string) =>
    status === 'CANCELLED' || status === 'Dibatalkan' || status === 'Batal';

  let totalRevenue = 0;
  let totalBoxesSold = 0;
  let completedOrders = 0;
  let activeOrders = 0;
  let cancelledOrders = 0;

  filteredOrders.forEach((order) => {
    if (isCancelled(order.status)) {
      cancelledOrders += 1;
      return;
    }
    totalRevenue += order.totalPrice || 0;
    totalBoxesSold += order.totalQty || 0;
    if (order.status === 'COMPLETED' || order.status === 'Selesai') completedOrders += 1;
    else activeOrders += 1;
  });

  let totalDispatchedBoxes = 0;
  let deliveredDispatches = 0;
  let inTransitDispatches = 0;

  filteredDispatches.forEach((log) => {
    totalDispatchedBoxes += log.quantity || 0;
    if (log.status === 'Selesai & Diterima') deliveredDispatches += 1;
    else inTransitDispatches += 1;
  });

  const branchBreakdown: MonthlyBranchBreakdown[] = BRANCH_OPTIONS.map((b) => {
    const matchedOutlet = outlets.find((o) => matchesBranch(o.id, b.id));
    const branchName = matchedOutlet?.name || b.label;
    const branchOrders = filteredOrders.filter(
      (o) => matchesBranch(o.outletId, b.id) && !isCancelled(o.status)
    );
    const boxesSold = branchOrders.reduce((s, o) => s + (o.totalQty || 0), 0);
    const revenue = branchOrders.reduce((s, o) => s + (o.totalPrice || 0), 0);

    const branchStocks = inventoryState[b.id] || {};
    let currentStock = 0;
    let lowStockVariants = 0;
    products.forEach((p) => {
      const v = branchStocks[p.id];
      const stock = v ? v.stock : 0;
      const threshold = v ? v.minAlertThreshold : 5;
      currentStock += stock;
      if (getStockStatusLevel(stock, threshold) !== 'Melimpah') {
        lowStockVariants += 1;
      }
    });

    const restockBoxesReceived = filteredDispatches
      .filter((d) => matchesBranch(d.targetOutletId, b.id) && d.status === 'Selesai & Diterima')
      .reduce((s, d) => s + d.quantity, 0);

    return {
      branchId: normalizeBranchId(b.id),
      branchName,
      ordersCount: branchOrders.length,
      boxesSold,
      revenue,
      currentStock,
      lowStockVariants,
      restockBoxesReceived,
    };
  });

  const productSalesMap: Record<string, { boxes: number; revenue: number }> = {};
  filteredOrders.forEach((order) => {
    if (isCancelled(order.status)) return;
    (order.items || []).forEach((item) => {
      if (!productSalesMap[item.productId]) {
        productSalesMap[item.productId] = { boxes: 0, revenue: 0 };
      }
      productSalesMap[item.productId].boxes += item.qty || 0;
      productSalesMap[item.productId].revenue += item.subtotal || (item.qty || 0) * (item.price || 25000);
    });
  });

  const productBreakdown: MonthlyProductBreakdown[] = products
    .map((p) => {
      const sales = productSalesMap[p.id] || { boxes: 0, revenue: 0 };
      let networkStock = 0;
      BRANCH_OPTIONS.forEach((b) => {
        networkStock += inventoryState[b.id]?.[p.id]?.stock || 0;
      });
      const sharePercent =
        totalBoxesSold > 0 ? Math.round((sales.boxes / totalBoxesSold) * 100) : 0;
      return {
        productId: p.id,
        productName: p.name,
        category: p.category,
        boxesSold: sales.boxes,
        revenue: sales.revenue,
        networkStock,
        sharePercent,
      };
    })
    .sort((a, b) => b.boxesSold - a.boxesSold || a.productName.localeCompare(b.productName));

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    totalRevenue,
    totalBoxesSold,
    totalOrders: filteredOrders.length,
    completedOrders,
    activeOrders,
    cancelledOrders,
    totalDispatchedBoxes,
    deliveredDispatches,
    inTransitDispatches,
    branchBreakdown,
    productBreakdown,
    dispatchesInMonth: filteredDispatches,
  };
}

export function formatMonthlyReportCsv(report: MonthlyReportData): string {
  const lines: string[] = [];
  lines.push(`Laporan Bulanan Cheeseholic,${report.monthLabel}`);
  lines.push(`Total Omzet (IDR),${report.totalRevenue}`);
  lines.push(`Total Box Terjual,${report.totalBoxesSold}`);
  lines.push(`Total Pesanan,${report.totalOrders}`);
  lines.push(`Total Box Pasokan Dapur,${report.totalDispatchedBoxes}`);
  lines.push('');
  lines.push('Cabang,Pesanan,Box Terjual,Omzet (IDR),Stok Saat Ini,Varian Menipis,Pasokan Diterima');
  report.branchBreakdown.forEach((b) => {
    lines.push(
      `"${b.branchName}",${b.ordersCount},${b.boxesSold},${b.revenue},${b.currentStock},${b.lowStockVariants},${b.restockBoxesReceived}`
    );
  });
  lines.push('');
  lines.push('Varian Cheesecake,Box Terjual,Omzet (IDR),Porsi (%),Total Stok Jaringan');
  report.productBreakdown.forEach((p) => {
    lines.push(
      `"${p.productName}",${p.boxesSold},${p.revenue},${p.sharePercent}%,${p.networkStock}`
    );
  });
  return lines.join('\n');
}
