import React, { useState } from 'react';
import { Product, Outlet, formatRupiah } from '../utils/orderCalculator';
import { VariantStock, StockDispatchLog } from '../utils/inventoryManager';
import { DirectOrder } from '../utils/orderManager';
import { BRANCH_OPTIONS, getBranchInventoryRows } from '../utils/branchFilter';

interface CentralMonitoringViewProps {
  products: Product[];
  outlets: Outlet[];
  inventoryState: Record<string, Record<string, VariantStock>>;
  dispatchLogs: StockDispatchLog[];
  orders: DirectOrder[];
}

export const CentralMonitoringView: React.FC<CentralMonitoringViewProps> = ({
  products,
  outlets,
  inventoryState,
  dispatchLogs,
  orders,
}) => {
  const [selectedOutletFilter, setSelectedOutletFilter] = useState<string>('all');

  const activeOutlets = selectedOutletFilter === 'all'
    ? outlets
    : outlets.filter((o) => o.id === selectedOutletFilter);

  const activeDispatches = dispatchLogs.filter((l) => l.status !== 'Selesai & Diterima');

  // Compute total brand-wide stats
  let totalBrandBoxes = 0;
  let totalLowStockCount = 0;
  let totalOutStockCount = 0;

  outlets.forEach((outlet) => {
    const rows = getBranchInventoryRows(products, inventoryState, outlet.id);
    rows.forEach((r) => {
      totalBrandBoxes += r.stock;
      if (r.status === 'Low Stock') totalLowStockCount += 1;
      if (r.status === 'Out of Stock') totalOutStockCount += 1;
    });
  });

  const totalBrandRevenue = orders
    .filter((o) => o.status !== 'Dibatalkan')
    .reduce((sum, o) => sum + o.totalPrice, 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="no-print bg-gradient-to-r from-[#311309] to-[#4A1D0F] rounded-3xl p-6 text-white shadow-xl border border-[#FFCC00]/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFCC00] text-[#311309] rounded-full text-xs font-headline font-extrabold uppercase tracking-wider mb-2">
            <span className="material-symbols-outlined text-sm">visibility</span>
            Pusat Produksi &amp; Cabang Monitoring
          </span>
          <h1 className="font-headline font-black text-2xl sm:text-3xl text-white tracking-tight">
            Monitoring Terpusat Seluruh Cabang
          </h1>
          <p className="font-body text-xs sm:text-sm text-gray-300 mt-1 max-w-2xl">
            Pantauan real-time inventaris 5 cabang outlet, kapasitas produksi dapur pusat, dan status pengiriman driver online (Read-Only khusus Admin Pusat).
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white/10 px-4 py-2.5 rounded-2xl border border-white/20">
          <span className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-headline font-bold text-xs text-white">Live Sync Active</span>
        </div>
      </div>

      {/* Brand-Wide KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Total Stok Seluruh Cabang
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#311309] tabular-nums">
              {totalBrandBoxes}
            </span>
            <span className="text-xs text-[#5C4033] font-medium">boxes in stock</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Total Pendapatan Brand
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-2xl text-emerald-700 tabular-nums">
              {formatRupiah(totalBrandRevenue)}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Varian Menipis / Kritis
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#EA580C] tabular-nums">
              {totalLowStockCount + totalOutStockCount}
            </span>
            <span className="text-xs text-[#5C4033] font-medium tabular-nums">
              ({totalOutStockCount} habis)
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Pengiriman Driver Online Aktif
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#311309] tabular-nums">
              {activeDispatches.length}
            </span>
            <span className="text-xs text-[#5C4033] font-medium">sedang dikirim ke outlet</span>
          </div>
        </div>
      </div>

      {/* Central Production & Logistics Transit Overview */}
      <div className="bg-white rounded-2xl p-6 border border-[#311309]/10 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#311309]/10">
          <div>
            <h2 className="font-headline font-black text-lg text-[#311309]">
              Status Logistik &amp; Pengiriman Dapur Pusat
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Pemantauan pengiriman batch produksi aktif dari Central Kitchen ke seluruh outlet
            </p>
          </div>
          <span className="font-mono-nums text-xs font-bold px-3 py-1 rounded-lg bg-[#FFF8E1] text-[#311309]">
            {activeDispatches.length} aktif
          </span>
        </div>

        {activeDispatches.length === 0 ? (
          <div className="py-6 text-center bg-[#FFFBEB] rounded-xl border border-[#311309]/10">
            <span className="material-symbols-outlined text-2xl text-emerald-600">check_circle</span>
            <p className="font-headline font-bold text-sm text-[#311309] mt-1">
              Semua kiriman pasokan telah diterima oleh outlet masing-masing
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeDispatches.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-xl border border-[#FFCC00]/50 bg-[#FFFDF7] space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-nums font-bold text-xs text-[#311309]">{log.id}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-headline font-bold bg-[#FFCC00] text-[#311309]">
                    {log.status}
                  </span>
                </div>
                <div>
                  <p className="font-headline font-extrabold text-sm text-[#311309]">
                    +{log.quantity} Box {log.productName}
                  </p>
                  <p className="font-body text-xs text-[#5C4033]">
                    Tujuan: <strong className="text-[#311309]">{log.targetOutletName}</strong>
                  </p>
                  <p className="font-body text-[11px] text-gray-500 mt-0.5">
                    Driver: {log.courierName} • {log.timestamp}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Multi-Branch Inventory Matrix Table */}
      <div className="bg-white rounded-2xl p-6 border border-[#311309]/10 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#311309]/10">
          <div>
            <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
              Matriks Stok Komprehensif Seluruh Cabang
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Tabel monitoring stok 12 varian cheesecake di 5 cabang outlet secara simultan
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedOutletFilter}
              onChange={(e) => setSelectedOutletFilter(e.target.value)}
              className="bg-[#FFF8E1] text-[#311309] font-headline font-bold text-xs px-3 py-2 rounded-xl border border-[#311309]/15 focus:outline-none"
            >
              <option value="all">Semua Cabang (5 Outlet)</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#311309]/15 text-xs font-headline font-extrabold uppercase tracking-wider text-[#5C4033]">
                <th className="py-3 pr-4">Varian Cheesecake</th>
                {activeOutlets.map((o) => (
                  <th key={o.id} className="py-3 px-3 text-right">
                    {o.name.replace('Outlet ', '')}
                  </th>
                ))}
                <th className="py-3 pl-4 text-right">Total Brand</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#311309]/10">
              {products.map((product) => {
                let rowTotalStock = 0;
                return (
                  <tr key={product.id} className="hover:bg-[#FFFDF5] transition-colors">
                    <td className="py-3 pr-4 font-headline font-bold text-[#311309]">
                      <div className="flex items-center gap-2">
                        <span>{product.name}</span>
                        <span className="text-[10px] text-gray-400 font-mono">({product.category})</span>
                      </div>
                    </td>
                    {activeOutlets.map((o) => {
                      const branchStocks = inventoryState[o.id] || {};
                      const stockVal = branchStocks[product.id]?.stock ?? 0;
                      rowTotalStock += stockVal;
                      const isLow = stockVal <= 5;
                      const isZero = stockVal <= 0;

                      return (
                        <td key={o.id} className="py-3 px-3 text-right font-mono-nums font-bold">
                          <span
                            className={`px-2 py-1 rounded-lg text-xs ${
                              isZero
                                ? 'bg-amber-900 text-white'
                                : isLow
                                ? 'bg-[#FFCC00] text-[#311309]'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {stockVal} box
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-3 pl-4 text-right font-mono-nums font-black text-[#311309]">
                      {rowTotalStock} box
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
