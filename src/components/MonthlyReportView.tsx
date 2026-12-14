import React from 'react';
import { Product, Outlet, formatRupiah } from '../utils/orderCalculator';
import { DirectOrder, isOrderCancelled } from '../utils/orderManager';

interface MonthlyReportViewProps {
  products: Product[];
  outlets: Outlet[];
  orders: DirectOrder[];
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  outlets,
  orders,
}) => {
  const currentMonthName = 'November 2026';

  const validOrders = orders.filter((o) => !isOrderCancelled(o.status));
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.totalPrice, 0);
  const totalBoxesSold = validOrders.reduce((sum, o) => sum + o.totalQty, 0);
  const totalOrdersCount = validOrders.length;
  const avgOrderValue = totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;

  // Branch breakdown
  const branchStats = outlets.map((outlet) => {
    const branchOrders = validOrders.filter((o) => o.outletId === outlet.id);
    const revenue = branchOrders.reduce((sum, o) => sum + o.totalPrice, 0);
    const boxes = branchOrders.reduce((sum, o) => sum + o.totalQty, 0);
    return {
      outletId: outlet.id,
      outletName: outlet.name,
      orderCount: branchOrders.length,
      revenue,
      boxes,
    };
  });

  // Variant breakdown
  const variantMap: Record<string, { name: string; qty: number; revenue: number }> = {};
  validOrders.forEach((o) => {
    o.items.forEach((item) => {
      if (!variantMap[item.productId]) {
        variantMap[item.productId] = { name: item.productName, qty: 0, revenue: 0 };
      }
      variantMap[item.productId].qty += item.qty;
      variantMap[item.productId].revenue += item.subtotal;
    });
  });

  const topVariants = Object.values(variantMap).sort((a, b) => b.qty - a.qty);

  return (
    <div className="space-y-6">
      {/* Top Banner with Print Button */}
      <div className="no-print bg-white rounded-3xl p-6 border border-[#311309]/10 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="font-headline font-bold text-xs uppercase tracking-widest text-[#EA580C]">
            Laporan Keuangan &amp; Operasional • Khusus Admin Pusat
          </span>
          <h1 className="font-headline font-black text-2xl sm:text-3xl text-[#311309] tracking-tight mt-0.5">
            Laporan Bulanan — {currentMonthName}
          </h1>
          <p className="font-body text-xs sm:text-sm text-[#5C4033] mt-1">
            Rekapitulasi penjualan, omzet seluruh cabang, dan performa produk Cheeseholic.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-xs sm:text-sm shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-lg">print</span>
          <span>Cetak Laporan Bulanan</span>
        </button>
      </div>

      {/* Printable Report Sheet Container */}
      <div className="print-only-sheet bg-white rounded-3xl p-6 sm:p-8 border border-[#311309]/15 shadow-xl space-y-6">
        {/* Printable Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-[#311309]/20">
          <div>
            <span className="font-headline font-black text-xl text-[#311309] block">
              CHEESEHOLIC INDONESIA — LAPORAN BULANAN PUSAT
            </span>
            <p className="text-xs text-[#5C4033] mt-0.5">
              Periode: <strong>{currentMonthName}</strong> • Diterbitkan oleh: Admin Pusat &amp; Manajemen
            </p>
          </div>
          <div className="text-right font-mono-nums text-xs text-[#5C4033]">
            Tanggal Cetak: {new Date().toLocaleDateString('id-ID')}
          </div>
        </div>

        {/* 4 Summary Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#FFCC00]/50 shadow-xs">
            <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
              Total Omzet Brand
            </span>
            <p className="font-headline font-black text-2xl text-emerald-700 mt-2">
              {formatRupiah(totalRevenue)}
            </p>
          </div>

          <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#FFCC00]/50 shadow-xs">
            <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
              Total Box Terjual
            </span>
            <p className="font-headline font-black text-2xl text-[#311309] mt-2 tabular-nums">
              {totalBoxesSold} box
            </p>
          </div>

          <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#FFCC00]/50 shadow-xs">
            <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
              Total Transaksi Berhasil
            </span>
            <p className="font-headline font-black text-2xl text-[#311309] mt-2 tabular-nums">
              {totalOrdersCount} pesanan
            </p>
          </div>

          <div className="bg-[#FFFDF7] rounded-2xl p-4 border border-[#FFCC00]/50 shadow-xs">
            <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
              Rata-rata Nilai Order
            </span>
            <p className="font-headline font-black text-xl text-[#EA580C] mt-2 tabular-nums">
              {formatRupiah(avgOrderValue)}
            </p>
          </div>
        </div>

        {/* Branch Breakdown Table */}
        <div className="space-y-3 pt-4">
          <h2 className="font-headline font-black text-lg text-[#311309]">
            Rekapitulasi Kinerja Per Cabang Outlet
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[#311309] text-xs font-headline font-extrabold uppercase text-[#311309]">
                  <th className="py-3 pr-4">Nama Cabang Outlet</th>
                  <th className="py-3 px-3 text-right">Jumlah Pesanan</th>
                  <th className="py-3 px-3 text-right">Box Terjual</th>
                  <th className="py-3 pl-4 text-right">Total Pendapatan (Omzet)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {branchStats.map((branch) => (
                  <tr key={branch.outletId} className="hover:bg-stone-50">
                    <td className="py-3 pr-4 font-headline font-bold text-[#311309]">
                      {branch.outletName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-[#5C4033]">
                      {branch.orderCount} pesanan
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-[#5C4033]">
                      {branch.boxes} box
                    </td>
                    <td className="py-3 pl-4 text-right font-mono-nums font-black text-emerald-800">
                      {formatRupiah(branch.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#311309] font-headline font-black text-[#311309]">
                  <td className="py-3">Total Seluruh Cabang</td>
                  <td className="py-3 px-3 text-right font-mono-nums">{totalOrdersCount} pesanan</td>
                  <td className="py-3 px-3 text-right font-mono-nums">{totalBoxesSold} box</td>
                  <td className="py-3 pl-4 text-right font-mono-nums text-emerald-900">
                    {formatRupiah(totalRevenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Top Selling Variants Table */}
        <div className="space-y-3 pt-6">
          <h2 className="font-headline font-black text-lg text-[#311309]">
            Performa Penjualan Varian Cheesecake Terlaris
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[#311309] text-xs font-headline font-extrabold uppercase text-[#311309]">
                  <th className="py-3 pr-4">Peringkat &amp; Varian</th>
                  <th className="py-3 px-3 text-right">Box Terjual</th>
                  <th className="py-3 pl-4 text-right">Kontribusi Omzet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {topVariants.map((v, idx) => (
                  <tr key={v.name} className="hover:bg-stone-50">
                    <td className="py-3 pr-4 font-headline font-bold text-[#311309] flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#FFCC00] text-[#311309] flex items-center justify-center text-xs font-black">
                        #{idx + 1}
                      </span>
                      <span>{v.name}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-semibold text-[#5C4033]">
                      {v.qty} box
                    </td>
                    <td className="py-3 pl-4 text-right font-mono-nums font-black text-[#EA580C]">
                      {formatRupiah(v.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Signatures Footer */}
        <div className="pt-10 grid grid-cols-2 gap-8 text-xs font-body text-[#5C4033] border-t border-stone-200">
          <div className="text-center space-y-12">
            <p>Disetujui Oleh,</p>
            <p className="font-headline font-bold text-[#311309]">Direktur Utama / Manajemen Pusat</p>
          </div>
          <div className="text-center space-y-12">
            <p>Dilaporkan Oleh,</p>
            <p className="font-headline font-bold text-[#311309]">Admin Pusat &amp; Keuangan</p>
          </div>
        </div>
      </div>
    </div>
  );
};
