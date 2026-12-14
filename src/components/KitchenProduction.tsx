import React, { useState, useEffect } from 'react';
import { Product, Outlet } from '../utils/orderCalculator';
import { VariantStock, StockDispatchLog, getStockStatusLevel } from '../utils/inventoryManager';
import { DirectOrder, OrderStatus } from '../utils/orderManager';
import {
  findOutletByBranchId,
  filterDispatchesByBranch,
  findActiveDispatchForVariant,
  groupOrdersForKds,
} from '../utils/branchFilter';
import { ONLINE_DRIVER_OPTIONS } from '../data/initialInventory';

interface KitchenProductionProps {
  products: Product[];
  outlets: Outlet[];
  activeBranchId?: string;
  orders?: DirectOrder[];
  onUpdateOrderStatus?: (
    orderId: string,
    newStatus: OrderStatus,
    customToast?: { title: string; message: string }
  ) => void;
  inventoryState: Record<string, Record<string, VariantStock>>;
  dispatchLogs?: StockDispatchLog[];
  onAddDispatchLog: (log: StockDispatchLog) => void;
  onGoToDashboard?: () => void;
  readOnlyMonitoring?: boolean;
}

type KdsColumnKey = 'todo' | 'cooking' | 'done';

export const KitchenProduction: React.FC<KitchenProductionProps> = ({
  products,
  outlets,
  activeBranchId = 'kedaton',
  orders = [],
  onUpdateOrderStatus,
  inventoryState,
  dispatchLogs = [],
  onAddDispatchLog,
  onGoToDashboard,
  readOnlyMonitoring = false,
}) => {
  const activeOutlet = findOutletByBranchId(outlets, activeBranchId) || outlets[0];

  const [targetOutletId, setTargetOutletId] = useState<string>(activeOutlet.id);
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0].id);
  const [batchQuantity, setBatchQuantity] = useState<number>(20);
  const [selectedDriverId, setSelectedDriverId] = useState<string>(ONLINE_DRIVER_OPTIONS[0].id);
  const [driverPlateInfo, setDriverPlateInfo] = useState<string>('');
  const [kitchenNotes, setKitchenNotes] = useState<string>('Batch freshly baked siap kirim thermal box via driver online');
  const [formSuccessMessage, setFormSuccessMessage] = useState<string | null>(null);
  const [draggingOrderId, setDraggingOrderId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KdsColumnKey | null>(null);
  const [bomFeedback, setBomFeedback] = useState<string | null>(null);

  useEffect(() => {
    setTargetOutletId(activeOutlet.id);
  }, [activeOutlet.id]);

  // Strict branch isolation for KDS Kanban Board & dispatches
  const kdsColumns = groupOrdersForKds(orders, activeOutlet.id);
  const branchDispatches = filterDispatchesByBranch(dispatchLogs, activeOutlet.id);

  // Identify low/empty items strictly for the active branch
  const criticalItemsList: Array<{
    outlet: Outlet;
    product: Product;
    stock: number;
    status: 'Habis' | 'Menipis';
  }> = [];

  const oStocks = inventoryState[activeOutlet.id] || {};
  products.forEach((product) => {
    const vStock = oStocks[product.id] || { stock: 0, minAlertThreshold: 5 };
    const level = getStockStatusLevel(vStock.stock, vStock.minAlertThreshold);
    if (level !== 'Melimpah') {
      criticalItemsList.push({
        outlet: activeOutlet,
        product,
        stock: vStock.stock,
        status: level as 'Habis' | 'Menipis',
      });
    }
  });

  const handleCompleteOrderWithBom = (order: DirectOrder) => {
    if (readOnlyMonitoring) return;
    const summaryItems = order.items.map((it) => `${it.qty}× ${it.productName}`).join(', ');
    if (onUpdateOrderStatus) {
      onUpdateOrderStatus(order.id, 'Selesai', {
        title: 'Success: Stock Auto-Deducted based on Bill of Materials',
        message: `${order.id} (${summaryItems}) selesai di ${activeOutlet.name}. Stok bahan baku otomatis terpotong.`,
      });
    }
    setBomFeedback(`Success: Stock Auto-Deducted based on Bill of Materials (${order.id})`);
    setTimeout(() => setBomFeedback(null), 5000);
  };

  const handleMoveToColumn = (order: DirectOrder, col: KdsColumnKey) => {
    if (readOnlyMonitoring) return;
    if (col === 'done') {
      if (order.status !== 'Selesai') {
        handleCompleteOrderWithBom(order);
      }
      return;
    }
    if (col === 'cooking' && order.status !== 'Diproses') {
      onUpdateOrderStatus?.(order.id, 'Diproses');
      return;
    }
    if (col === 'todo' && order.status !== 'Baru') {
      onUpdateOrderStatus?.(order.id, 'Baru');
    }
  };

  const handleDropOnColumn = (e: React.DragEvent<HTMLDivElement>, col: KdsColumnKey) => {
    e.preventDefault();
    setDragOverCol(null);
    if (readOnlyMonitoring) return;
    const droppedId = e.dataTransfer.getData('text/plain') || draggingOrderId;
    setDraggingOrderId(null);
    if (!droppedId) return;
    const foundOrder = orders.find((o) => o.id === droppedId);
    if (!foundOrder) return;
    handleMoveToColumn(foundOrder, col);
  };

  const handleQuickRestokSelect = (outletId: string, productId: string) => {
    if (readOnlyMonitoring) return;
    setTargetOutletId(outletId);
    setSelectedProductId(productId);
    setBatchQuantity(20);
  };

  const handleSubmitDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyMonitoring) return;
    if (batchQuantity <= 0) return;

    const targetOutlet = outlets.find((o) => o.id === targetOutletId) || activeOutlet;
    const targetProduct = products.find((p) => p.id === selectedProductId) || products[0];
    const driverObj = ONLINE_DRIVER_OPTIONS.find((c) => c.id === selectedDriverId) || ONLINE_DRIVER_OPTIONS[0];
    const driverDisplayName = driverPlateInfo.trim()
      ? `${driverObj.name} • ${driverPlateInfo.trim()}`
      : driverObj.name;

    const now = new Date();
    const timestampStr = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
    const newId = `TRX-${Math.floor(100 + Math.random() * 900)}`;

    const newLog: StockDispatchLog = {
      id: newId,
      timestamp: timestampStr,
      productName: targetProduct.name,
      quantity: batchQuantity,
      fromOutletOrKitchen: 'Dapur Utama Central Kedaton',
      targetOutletId: targetOutlet.id,
      targetOutletName: targetOutlet.name,
      courierName: driverDisplayName,
      courierPhone: driverObj.phone,
      status: 'Dalam Perjalanan',
      notes: kitchenNotes,
    };

    onAddDispatchLog(newLog);
    setDriverPlateInfo('');

    setFormSuccessMessage(
      `Pengiriman ${batchQuantity} box ${targetProduct.name} ke ${targetOutlet.name} via ${driverObj.name} berhasil dikirim!`
    );

    setTimeout(() => setFormSuccessMessage(null), 4000);
  };

  const columns: Array<{
    key: KdsColumnKey;
    title: string;
    subtitle: string;
    accentClass: string;
    headerBg: string;
    items: DirectOrder[];
  }> = [
    {
      key: 'todo',
      title: 'Antrean Baru',
      subtitle: 'Pesanan Baru Masuk',
      accentClass: 'border-[#EA580C]',
      headerBg: 'bg-[#FFF3E0] text-[#311309]',
      items: kdsColumns.todo,
    },
    {
      key: 'cooking',
      title: 'Sedang Diproses',
      subtitle: 'Sedang Disiapkan / Dikemas',
      accentClass: 'border-[#FFCC00]',
      headerBg: 'bg-[#FFCC00] text-[#311309]',
      items: kdsColumns.cooking,
    },
    {
      key: 'done',
      title: 'Selesai',
      subtitle: 'Selesai & Stok Terpotong Otomatis',
      accentClass: 'border-emerald-600',
      headerBg: 'bg-emerald-600 text-white',
      items: kdsColumns.done,
    },
  ];

  return (
    <div className="flex flex-col w-full pb-28 space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {readOnlyMonitoring && (
              <span
                data-testid="kitchen-readonly-banner"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#311309] text-[#FFCC00] font-headline font-bold text-[10px] uppercase tracking-wider"
              >
                <span className="material-symbols-outlined text-xs">visibility</span>
                Mode Monitoring Pusat Produksi • Hanya Lihat
              </span>
            )}
            <span className="font-headline font-bold text-xs uppercase tracking-widest text-[#EA580C]">
              Layar Produksi Dapur (KDS) • {activeOutlet.name}
            </span>
          </div>
          <h1 className="font-headline font-black text-2xl sm:text-3xl text-[#311309] tracking-tight mt-0.5">
            {readOnlyMonitoring
              ? 'Monitoring Pusat Produksi & Antrian KDS'
              : 'Eksekusi Produksi Dapur & Pesanan'}
          </h1>
          <p className="font-body text-xs sm:text-sm text-[#5C4033] mt-1 max-w-xl">
            {readOnlyMonitoring
              ? `Pantau progres produksi dan sinkronisasi pasokan dari Dapur Utama ke cabang ${activeOutlet.name.replace('Outlet ', '')} dalam mode Hanya Lihat.`
              : `Tarik tiket ke kolom Selesai atau klik Pesanan Selesai untuk menyelesaikan pesanan cabang ${activeOutlet.name.replace('Outlet ', '')} dan memotong stok otomatis sesuai resep & bahan baku.`}
          </p>
        </div>

        {onGoToDashboard && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToDashboard}
              className="btn-press px-4 py-2.5 bg-[#FFF8E1] hover:bg-[#FFCC00]/50 text-[#311309] rounded-xl font-headline font-bold text-xs flex items-center gap-1.5 cursor-pointer border border-[#311309]/10"
            >
              <span className="material-symbols-outlined text-base">dashboard</span>
              <span>Admin Outlet</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline BOM Feedback Alert */}
      {bomFeedback && (
        <div
          data-testid="kds-bom-feedback"
          role="status"
          className="bg-emerald-600 text-white rounded-2xl p-4 shadow-md flex items-center gap-3"
        >
          <span className="material-symbols-outlined text-2xl shrink-0">task_alt</span>
          <p className="font-headline font-bold text-xs sm:text-sm">{bomFeedback}</p>
        </div>
      )}

      {/* HIGH-CONTRAST KANBAN BOARD (TO DO, COOKING, DONE) */}
      <section
        data-testid="kds-kanban-board"
        aria-label="Papan Antrean Produksi Dapur"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {columns.map((col) => (
          <div
            key={col.key}
            data-testid={`kds-column-${col.key}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverCol !== col.key) setDragOverCol(col.key);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDropOnColumn(e, col.key)}
            className={`bg-white rounded-2xl border-2 transition-all flex flex-col min-h-[320px] shadow-xs ${
              dragOverCol === col.key
                ? 'border-[#EA580C] bg-[#FFF8E1]/50 scale-[1.01]'
                : 'border-[#311309]/15'
            }`}
          >
            {/* Column Header */}
            <div className={`px-4 py-3.5 rounded-t-xl flex items-center justify-between ${col.headerBg}`}>
              <div>
                <h2 className="font-headline font-black text-base tracking-tight">{col.title}</h2>
                <p className="font-body text-[11px] opacity-80">{col.subtitle}</p>
              </div>
              <span className="font-mono-nums font-black text-sm px-2.5 py-1 rounded-lg bg-white/90 text-[#311309]">
                {col.items.length}
              </span>
            </div>

            {/* Tickets List */}
            <div className="p-3 space-y-3 flex-1">
              {col.items.length === 0 ? (
                <div className="h-full min-h-[200px] rounded-xl border border-dashed border-[#311309]/20 flex flex-col items-center justify-center p-4 text-center text-[#5C4033]">
                  <span className="material-symbols-outlined text-2xl opacity-50 mb-1">
                    {col.key === 'done' ? 'verified' : col.key === 'cooking' ? 'skillet' : 'receipt_long'}
                  </span>
                  <p className="font-headline font-bold text-xs text-[#311309]">
                    Tidak ada tiket di {col.title}
                  </p>
                  <p className="font-body text-[11px] mt-0.5">
                    {col.key === 'done'
                      ? 'Tarik tiket ke sini untuk selesaikan pesanan.'
                      : `Pesanan ${activeOutlet.name.replace('Outlet ', '')} tampil di sini.`}
                  </p>
                </div>
              ) : (
                col.items.map((order) => (
                  <article
                    key={order.id}
                    draggable={!readOnlyMonitoring}
                    onDragStart={(e) => {
                      if (readOnlyMonitoring) return;
                      e.dataTransfer.setData('text/plain', order.id);
                      setDraggingOrderId(order.id);
                    }}
                    onDragEnd={() => {
                      setDraggingOrderId(null);
                      setDragOverCol(null);
                    }}
                    data-testid={`kds-ticket-${order.id}`}
                    className={`p-4 rounded-xl border-l-4 ${col.accentClass} border border-[#311309]/15 bg-[#FFFDF7] space-y-2.5 ${
                      readOnlyMonitoring ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                    } shadow-xs hover:shadow-sm transition-shadow`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-nums font-black text-sm text-[#311309]">
                        {order.id}
                      </span>
                      <span className="font-mono-nums text-[11px] font-semibold text-[#5C4033]">
                        {order.createdAt}
                      </span>
                    </div>

                    <div>
                      <p className="font-headline font-bold text-xs text-[#311309]">
                        {order.customerName} •{' '}
                        <span className="text-[#EA580C]">
                          {order.deliveryMode === 'delivery' ? 'Antar dengan Ojol' : 'Ambil Sendiri'}
                        </span>
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {order.items.map((item, idx) => (
                          <li
                            key={`${order.id}-item-${idx}`}
                            className="font-body text-xs font-semibold text-[#311309] flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-[#311309]/10"
                          >
                            <span>{item.productName}</span>
                            <span className="font-mono-nums font-black text-[#EA580C]">
                              ×{item.qty}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {order.notes && (
                      <p className="text-[11px] font-body text-[#5C4033] bg-[#FFF8E1] px-2.5 py-1.5 rounded-lg">
                        Catatan: {order.notes}
                      </p>
                    )}

                    {/* Action Micro-Interactions (Hidden in Read-Only Monitoring Mode) */}
                    <div className="pt-1 flex items-center gap-2">
                      {readOnlyMonitoring ? (
                        <div className="w-full py-1.5 px-2.5 rounded-lg bg-[#FFF8E1] border border-[#311309]/15 text-[#5C4033] font-headline font-bold text-[11px] flex items-center justify-center gap-1">
                          <span className="material-symbols-outlined text-sm">visibility</span>
                          <span>Monitoring • Status Dikelola Dapur Pusat</span>
                        </div>
                      ) : (
                        <>
                          {col.key === 'todo' && (
                            <>
                              <button
                                type="button"
                                data-testid={`kds-start-cooking-${order.id}`}
                                onClick={() => handleMoveToColumn(order, 'cooking')}
                                className="flex-1 py-2 px-3 rounded-lg bg-[#FFCC00] hover:bg-[#F5BF00] text-[#311309] font-headline font-extrabold text-xs cursor-pointer transition-colors"
                              >
                                Mulai Masak
                              </button>
                              <button
                                type="button"
                                data-testid={`kds-complete-btn-${order.id}`}
                                onClick={() => handleCompleteOrderWithBom(order)}
                                className="flex-1 py-2 px-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-xs cursor-pointer transition-colors"
                              >
                                Pesanan Selesai
                              </button>
                            </>
                          )}

                          {col.key === 'cooking' && (
                            <button
                              type="button"
                              data-testid={`kds-complete-btn-${order.id}`}
                              onClick={() => handleCompleteOrderWithBom(order)}
                              className="w-full py-2.5 px-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <span className="material-symbols-outlined text-sm">check_circle</span>
                              <span>Pesanan Selesai</span>
                            </button>
                          )}

                          {col.key === 'done' && (
                            <div className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-headline font-bold text-[11px] flex items-center justify-center gap-1">
                              <span className="material-symbols-outlined text-sm">inventory_2</span>
                              <span>Stok Terpotong Otomatis</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        ))}
      </section>

      {/* CRITICAL STOCK ALERTS FOR ACTIVE BRANCH */}
      <div className="bg-white rounded-2xl p-5 shadow-xs border border-[#311309]/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#EA580C] text-xl">warning</span>
            <h2 className="font-headline font-bold text-base sm:text-lg text-[#311309]">
              Varian Menipis di {activeOutlet.name.replace('Outlet ', '')} ({criticalItemsList.length} Item)
            </h2>
          </div>
          <span className="text-xs font-body text-[#5C4033]">
            {readOnlyMonitoring ? 'Pantauan varian kritis cabang' : 'Klik item untuk isi otomatis'}
          </span>
        </div>

        {criticalItemsList.length === 0 ? (
          <div className="p-4 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-headline font-bold flex items-center gap-2 border border-emerald-200">
            <span className="material-symbols-outlined text-lg">check_circle</span>
            <span>Seluruh varian cheesecake di {activeOutlet.name} saat ini dalam kondisi aman!</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {criticalItemsList.map((item, idx) => {
              const activeTransit = findActiveDispatchForVariant(
                dispatchLogs,
                activeOutlet.id,
                item.product.id,
                item.product.name
              );

              return (
                <button
                  key={`${item.outlet.id}-${item.product.id}-${idx}`}
                  type="button"
                  disabled={readOnlyMonitoring}
                  data-testid={`critical-stock-card-${item.product.id}`}
                  onClick={() => handleQuickRestokSelect(item.outlet.id, item.product.id)}
                  className={`p-3 rounded-xl border text-left shrink-0 min-w-[205px] transition-colors ${
                    readOnlyMonitoring ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    activeTransit
                      ? 'border-[#FFCC00] bg-[#FFF8E1]/70 hover:bg-[#FFF8E1]'
                      : 'border-[#311309]/15 bg-[#FFFDF7] hover:bg-[#FFF8E1]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-headline font-bold text-xs text-[#8B4F2F]">
                      {item.outlet.name.replace('Outlet ', '')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.status === 'Habis'
                          ? 'bg-amber-900 text-white'
                          : 'bg-[#FFCC00] text-[#311309]'
                      }`}
                    >
                      {item.status === 'Habis' ? 'KOSONG (0)' : `SISA ${item.stock}`}
                    </span>
                  </div>

                  <div className="font-headline font-bold text-sm text-[#311309] truncate">
                    {item.product.name}
                  </div>

                  {activeTransit ? (
                    <span className="text-[11px] text-emerald-700 font-bold block mt-1">
                      +{activeTransit.quantity} Box • {activeTransit.status} ({activeTransit.id})
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#EA580C] font-bold block mt-1">
                      {readOnlyMonitoring ? 'Perlu Restok Cabang' : '+ Restok 20 Box →'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* CENTRAL KITCHEN DISPATCH FORM (HIDDEN IN READ-ONLY MONITORING) + SYNCHRONIZED STATUS LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {readOnlyMonitoring ? (
          <div
            data-testid="kitchen-dispatch-readonly-card"
            className="bg-white rounded-2xl p-6 shadow-xs border border-[#311309]/10 flex flex-col justify-center space-y-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#FFF8E1] text-[#EA580C] flex items-center justify-center border border-[#311309]/10">
              <span className="material-symbols-outlined text-2xl">visibility</span>
            </div>
            <h2 className="font-headline font-black text-lg text-[#311309]">
              Akses Monitoring Pusat Produksi (Hanya Lihat)
            </h2>
            <p className="font-body text-xs sm:text-sm text-[#5C4033] leading-relaxed">
              Staf Pusat hanya berwenang memantau aktivitas produksi dan progres pengiriman batch ke cabang. Penjadwalan kirim stok baru (<strong className="text-[#311309]">Kirim Batch Produksi</strong>) serta pembaruan status tiket KDS hanya dapat dilakukan oleh akun <strong className="text-[#311309]">Dapur Pusat (dapur.pusat)</strong>.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-[#311309]/10 space-y-4">
            <div className="border-b border-[#311309]/10 pb-3">
              <h2 className="font-headline font-bold text-lg text-[#311309]">
                Kirim Batch Produksi via Driver Online
              </h2>
              <p className="font-body text-xs text-[#5C4033]">
                Kirim stok baru ke {activeOutlet.name} menggunakan layanan driver online (GoSend / GrabExpress / Maxim / Lalamove).
              </p>
            </div>

            {formSuccessMessage && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-headline font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-lg">task_alt</span>
                <span>{formSuccessMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmitDispatch} className="space-y-3.5">
              <div>
                <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                  Cabang Outlet Tujuan
                </label>
                <select
                  value={targetOutletId}
                  onChange={(e) => setTargetOutletId(e.target.value)}
                  className="w-full bg-[#FFF8E1] text-[#311309] font-headline font-bold text-xs sm:text-sm p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.number}. {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                    Varian Cheesecake
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full bg-[#FFF8E1] text-[#311309] font-headline font-bold text-xs sm:text-sm p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                    Jumlah Box
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={batchQuantity}
                    onChange={(e) => setBatchQuantity(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-[#FFF8E1] text-[#311309] font-headline font-bold text-sm p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                    Layanan Driver Online
                  </label>
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="w-full bg-[#FFF8E1] text-[#311309] font-headline font-bold text-xs sm:text-sm p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    {ONLINE_DRIVER_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                    Nama / Plat Driver (Opsional)
                  </label>
                  <input
                    type="text"
                    value={driverPlateInfo}
                    onChange={(e) => setDriverPlateInfo(e.target.value)}
                    placeholder="Contoh: BE 1234 AB"
                    className="w-full bg-[#FFF8E1] text-[#311309] text-xs font-body p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="font-body text-xs font-semibold text-[#311309] block mb-1">
                  Catatan Pengiriman
                </label>
                <input
                  type="text"
                  value={kitchenNotes}
                  onChange={(e) => setKitchenNotes(e.target.value)}
                  className="w-full bg-[#FFF8E1] text-[#311309] text-xs font-body p-3 rounded-xl border border-[#311309]/15 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 px-4 bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-sm rounded-xl shadow-sm active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-lg">two_wheeler</span>
                <span>Kirim via Driver Online ke Outlet</span>
              </button>
            </form>
          </div>
        )}

        {/* LIVE SYNCHRONIZED STATUS LOG FOR STAFF (BRANCH-FILTERED) */}
        <div
          data-testid="kitchen-dispatch-sync-list"
          className="bg-white rounded-2xl p-6 shadow-xs border border-[#311309]/10 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#311309]/10 pb-3">
            <div>
              <h2 className="font-headline font-bold text-lg text-[#311309]">
                Sinkronisasi Kiriman — {activeOutlet.name.replace('Outlet ', '')}
              </h2>
              <p className="font-body text-xs text-[#5C4033]">
                Status diperbarui otomatis saat pihak outlet mengonfirmasi barang sudah diterima.
              </p>
            </div>
            <span className="font-mono-nums text-xs font-bold text-[#8B4F2F]">
              {branchDispatches.length} kiriman
            </span>
          </div>

          {branchDispatches.length === 0 ? (
            <p className="text-xs text-[#5C4033] text-center py-8 bg-[#FFFDF7] rounded-xl border border-[#311309]/10">
              Belum ada riwayat pengiriman stok untuk {activeOutlet.name}.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {branchDispatches.map((log) => {
                const isReceived = log.status === 'Selesai & Diterima';
                const hasArrived = log.status === 'Tiba di Outlet';
                return (
                  <div
                    key={log.id}
                    data-testid={`staff-sync-dispatch-${log.id}`}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isReceived
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : hasArrived
                        ? 'bg-orange-50 border-[#EA580C]/40'
                        : 'bg-[#FFFDF7] border-[#311309]/15'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-nums font-bold text-xs text-[#311309]">
                          {log.id}
                        </span>
                        <span className="font-headline font-bold text-sm text-[#311309]">
                          +{log.quantity} Box {log.productName}
                        </span>
                      </div>
                      <p className="text-xs text-[#5C4033] mt-0.5">
                        {log.courierName} • {log.timestamp}
                      </p>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-headline font-bold shrink-0 self-start sm:self-center ${
                        isReceived
                          ? 'bg-emerald-600 text-white'
                          : hasArrived
                          ? 'bg-[#EA580C] text-white'
                          : log.status === 'Dalam Perjalanan'
                          ? 'bg-[#FFCC00] text-[#311309]'
                          : 'bg-stone-200 text-[#311309]'
                      }`}
                    >
                      {isReceived ? 'Diterima Outlet' : log.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
