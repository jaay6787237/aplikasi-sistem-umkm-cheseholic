import React, { useState } from 'react';
import { Product, Outlet, formatRupiah } from '../utils/orderCalculator';
import { VariantStock, StockDispatchLog, DispatchStatus } from '../utils/inventoryManager';
import {
  DirectOrder,
  OrderStatus,
  StockLogEntry,
  formatOrderStatusLabel,
  isOrderPendingVerification,
  isOrderCompleted,
  isOrderCancelled,
} from '../utils/orderManager';
import {
  filterOrdersByBranch,
  getBranchInventoryRows,
  buildRestockListItems,
  findOutletByBranchId,
  getPendingDispatchesForBranch,
  matchesBranch,
} from '../utils/branchFilter';
import {
  OrderVerificationResult,
  evaluateOrderVerificationState,
  normalizeOrderCodeInput,
  formatVerificationTimestamp,
} from '../utils/orderVerification';
import {
  verifyRemoteOrderLookup,
  completeRemoteOrderVerification,
} from '../services/apiSync';

interface AdminDashboardProps {
  products: Product[];
  outlets: Outlet[];
  activeBranchId: string;
  orders: DirectOrder[];
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus) => void;
  onOrderVerified?: (payload: {
    order: DirectOrder;
    inventory?: Record<string, Record<string, VariantStock>>;
    stockLogs?: StockLogEntry[];
  }) => void;
  inventoryState: Record<string, Record<string, VariantStock>>;
  onUpdateStock: (outletId: string, productId: string, newStock: number) => void;
  dispatchLogs: StockDispatchLog[];
  stockLogs?: StockLogEntry[];
  onConfirmStockReceived?: (logId: string, newStatus: DispatchStatus) => void;
  readOnlyMonitoring?: boolean;
}

type OrderFilterTab = 'all' | 'pending' | 'Diproses' | 'Siap' | 'completed';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  products,
  outlets,
  activeBranchId,
  orders,
  onUpdateOrderStatus,
  onOrderVerified,
  inventoryState,
  onUpdateStock,
  dispatchLogs,
  stockLogs = [],
  onConfirmStockReceived,
  readOnlyMonitoring = false,
}) => {
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderFilterTab>('all');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'restock'>('all');
  const [isRestockModalOpen, setIsRestockModalOpen] = useState<boolean>(false);
  const [confirmedReceiptFeedback, setConfirmedReceiptFeedback] = useState<string | null>(null);
  const [recentIncrement, setRecentIncrement] = useState<{
    productName: string;
    quantity: number;
  } | null>(null);
  const [verifyCodeInput, setVerifyCodeInput] = useState<string>('');
  const [verificationResult, setVerificationResult] = useState<OrderVerificationResult | null>(null);
  const [isLookingUpOrder, setIsLookingUpOrder] = useState<boolean>(false);
  const [isConfirmingVerify, setIsConfirmingVerify] = useState<boolean>(false);
  const [verifyErrorMsg, setVerifyErrorMsg] = useState<string | null>(null);
  const [verifySuccessMsg, setVerifySuccessMsg] = useState<string | null>(null);

  const activeOutlet = findOutletByBranchId(outlets, activeBranchId) || outlets[0];
  const branchOrders = filterOrdersByBranch(orders, activeOutlet.id);
  const filteredOrders = branchOrders.filter((o) => {
    if (orderStatusFilter === 'all') return true;
    if (orderStatusFilter === 'pending') return isOrderPendingVerification(o.status);
    if (orderStatusFilter === 'completed') return isOrderCompleted(o.status);
    return o.status === orderStatusFilter;
  });

  const inventoryRows = getBranchInventoryRows(products, inventoryState, activeOutlet.id);
  const displayedInventory =
    inventoryFilter === 'restock'
      ? inventoryRows.filter((row) => row.status !== 'In Stock')
      : inventoryRows;

  const restockItems = buildRestockListItems(products, inventoryState, activeOutlet.id);
  const totalBranchBoxes = inventoryRows.reduce((sum, row) => sum + row.stock, 0);
  const totalRestockNeeded = restockItems.reduce((sum, row) => sum + row.restockNeeded, 0);

  const pendingDispatches = getPendingDispatchesForBranch(dispatchLogs, activeOutlet.id);
  const branchStockLogs = stockLogs.filter((log) => matchesBranch(log.outletId, activeOutlet.id));

  const runOrderLookup = async (rawCode: string) => {
    const cleanCode = normalizeOrderCodeInput(rawCode);
    setVerifyErrorMsg(null);
    setVerifySuccessMsg(null);
    if (!cleanCode) {
      setVerificationResult(null);
      setVerifyErrorMsg('Masukkan kode pesanan terlebih dahulu (contoh: CH-KDT-8921).');
      return;
    }

    setIsLookingUpOrder(true);
    try {
      const remote = await verifyRemoteOrderLookup(cleanCode, activeOutlet.id);
      if (remote.success && remote.verification) {
        setVerificationResult(remote.verification);
        return;
      }

      const localMatch = orders.find(
        (o) => normalizeOrderCodeInput(o.orderCode || o.id) === cleanCode
      );
      setVerificationResult(
        evaluateOrderVerificationState({
          rawCode: cleanCode,
          activeOutletId: activeOutlet.id,
          order: localMatch,
        })
      );
    } finally {
      setIsLookingUpOrder(false);
    }
  };

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runOrderLookup(verifyCodeInput);
  };

  const handleConfirmOrderVerification = async () => {
    if (!verificationResult || !verificationResult.canConfirm || readOnlyMonitoring) return;
    setIsConfirmingVerify(true);
    setVerifyErrorMsg(null);
    setVerifySuccessMsg(null);
    try {
      const res = await completeRemoteOrderVerification(verificationResult.code);
      if (!res.success || !res.order) {
        setVerifyErrorMsg(res.error || 'Gagal memverifikasi kode pesanan.');
        return;
      }

      if (onOrderVerified) {
        onOrderVerified({
          order: res.order,
          inventory: res.inventory,
          stockLogs: res.stockLogs,
        });
      }

      setVerificationResult({
        state: 'ALREADY_COMPLETED',
        code: res.order.orderCode || res.order.id,
        canConfirm: false,
        activeOutletId: activeOutlet.id,
        activeBranchName: activeOutlet.name,
        verifiedAt: res.order.verifiedAt ?? new Date().toISOString(),
        verifiedByName: res.order.verifiedByName ?? activeOutlet.name,
        order: res.order,
        message:
          res.message ||
          `Pesanan ${res.order.orderCode || res.order.id} selesai diverifikasi & stok cabang otomatis terpotong.`,
      });
      setVerifySuccessMsg(
        res.message ||
          `Kode ${res.order.orderCode || res.order.id} berhasil diverifikasi! Stok cabang otomatis berkurang.`
      );
    } finally {
      setIsConfirmingVerify(false);
    }
  };

  const handleConfirmStockReceived = (log: StockDispatchLog) => {
    if (log.status === 'Selesai & Diterima') return;
    if (onConfirmStockReceived) {
      onConfirmStockReceived(log.id, 'Selesai & Diterima');
    }
    setRecentIncrement({ productName: log.productName, quantity: log.quantity });
    setConfirmedReceiptFeedback(
      `Berhasil: Barang sudah diterima! (+${log.quantity} Box ${log.productName} ditambahkan ke stok & antrian ${log.id} dihapus)`
    );
    setTimeout(() => setRecentIncrement(null), 5000);
    setTimeout(() => setConfirmedReceiptFeedback(null), 6000);
  };

  return (
    <div className="space-y-6">
      {/* Top Branch Action Header */}
      <div className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {readOnlyMonitoring && (
              <span
                data-testid="readonly-monitoring-banner"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#311309] text-[#FFCC00] font-headline font-bold text-[10px] uppercase tracking-wider"
              >
                <span className="material-symbols-outlined text-xs">visibility</span>
                Mode Monitoring Staf Pusat • Hanya Lihat
              </span>
            )}
            <span className="font-headline font-bold text-xs uppercase tracking-widest text-[#EA580C]">
              {readOnlyMonitoring ? 'Monitoring Cabang' : 'Dasbor Admin Outlet'} • Cabang {activeOutlet.name.replace('Outlet ', '')}
            </span>
          </div>
          <h1
            data-testid="active-branch-heading"
            className="font-headline font-black text-2xl sm:text-3xl text-[#311309] tracking-tight mt-0.5"
          >
            {activeOutlet.name}
          </h1>
          <p className="font-body text-xs sm:text-sm text-[#5C4033] mt-1">
            {activeOutlet.address} • Jam Buka: {activeOutlet.hours}
          </p>
        </div>

        <button
          type="button"
          data-testid="print-restock-btn"
          onClick={() => setIsRestockModalOpen(true)}
          className="btn-press inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-lg">print</span>
          <span>Cetak Daftar Restok</span>
        </button>
      </div>

      {/* 3 Branch KPI Cards */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Pesanan Masuk Cabang
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#311309] tabular-nums">
              {branchOrders.length}
            </span>
            <span className="text-xs text-[#5C4033] font-medium">pesanan dalam antrean</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Stok Fisik Cabang
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#311309] tabular-nums">
              {totalBranchBoxes}
            </span>
            <span className="text-xs text-[#5C4033] font-medium">box tersedia</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#311309]/10 shadow-xs">
          <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
            Varian Perlu Restok
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-headline font-black text-3xl text-[#EA580C] tabular-nums">
              {restockItems.length}
            </span>
            <span className="text-xs text-[#5C4033] font-medium tabular-nums">
              ({totalRestockNeeded} box ke target penuh)
            </span>
          </div>
        </div>
      </div>

      {/* POS ORDER CODE VERIFICATION PANEL */}
      <section
        data-testid="order-verification-panel"
        className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#311309]/10">
          <div>
            <span className="font-headline font-bold text-[10px] uppercase tracking-widest text-[#EA580C]">
              Verifikasi Kode Pengambilan / Pembayaran
            </span>
            <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
              Cek &amp; Verifikasi Kode Pesanan — {activeOutlet.name.replace('Outlet ', '')}
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Masukkan kode unik pesanan pembeli (contoh: <strong>CH-KDT-8921</strong>) untuk mencocokkan cabang dan memotong stok outlet otomatis.
            </p>
          </div>
          <span className="font-mono-nums text-xs font-bold px-3 py-1 rounded-lg bg-[#FFF8E1] text-[#311309] shrink-0">
            {branchOrders.filter((o) => isOrderPendingVerification(o.status)).length} menunggu verifikasi
          </span>
        </div>

        <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            data-testid="order-verify-code-input"
            value={verifyCodeInput}
            onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
            placeholder="Masukkan kode pesanan (mis. CH-KDT-8921)"
            aria-label="Kode pesanan pelanggan"
            className="flex-1 px-4 py-3 rounded-xl border border-[#311309]/20 bg-[#FFFDF7] font-mono-nums font-bold text-sm text-[#311309] placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          />
          <button
            type="submit"
            data-testid="order-verify-lookup-btn"
            disabled={isLookingUpOrder}
            className="btn-press px-5 py-3 rounded-xl bg-[#311309] hover:bg-[#4A1D0F] text-[#FFCC00] font-headline font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-lg">qr_code_scanner</span>
            <span>{isLookingUpOrder ? 'Mengecek...' : 'Cek Kode Pesanan'}</span>
          </button>
        </form>

        {verifyErrorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-base shrink-0">error</span>
            <span>{verifyErrorMsg}</span>
          </div>
        )}

        {verifySuccessMsg && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-base shrink-0">check_circle</span>
            <span>{verifySuccessMsg}</span>
          </div>
        )}

        {verificationResult && (
          <div
            data-testid="order-verify-result-card"
            className={`p-4 rounded-xl border-2 space-y-3 ${
              verificationResult.state === 'VALID_PENDING'
                ? 'border-emerald-500 bg-emerald-50/50'
                : verificationResult.state === 'ALREADY_COMPLETED'
                ? 'border-stone-300 bg-stone-50'
                : 'border-rose-300 bg-rose-50/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono-nums font-black text-sm text-[#311309]">
                  {verificationResult.code || 'KODE TIDAK VALID'}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md font-headline font-bold text-[11px] uppercase ${
                    verificationResult.state === 'VALID_PENDING'
                      ? 'bg-emerald-600 text-white'
                      : verificationResult.state === 'ALREADY_COMPLETED'
                      ? 'bg-stone-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {verificationResult.state === 'VALID_PENDING'
                    ? 'Valid • Siap Verifikasi'
                    : verificationResult.state === 'ALREADY_COMPLETED'
                    ? 'Sudah Diverifikasi'
                    : verificationResult.state === 'WRONG_BRANCH'
                    ? 'Salah Cabang'
                    : verificationResult.state === 'CANCELLED'
                    ? 'Dibatalkan'
                    : 'Tidak Ditemukan'}
                </span>
              </div>
              {verificationResult.verifiedAt && (
                <span className="text-[11px] font-mono-nums text-[#5C4033]">
                  Diverifikasi: {formatVerificationTimestamp(verificationResult.verifiedAt)}
                </span>
              )}
            </div>

            <p className="text-xs font-semibold text-[#311309]">{verificationResult.message}</p>

            {verificationResult.order && (
              <div className="p-3 rounded-xl bg-white border border-[#311309]/10 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#311309]">
                    {verificationResult.order.customerName} ({verificationResult.order.customerPhone})
                  </span>
                  <span className="text-[#5C4033] font-semibold">
                    {verificationResult.order.deliveryMode === 'delivery' ? 'Antar dengan Ojol' : 'Ambil di Outlet'} •{' '}
                    {verificationResult.order.paymentMethod}
                  </span>
                </div>
                <div className="text-[#5C4033] space-y-1">
                  {verificationResult.order.items.map((it) => (
                    <div key={it.productId} className="flex justify-between">
                      <span>
                        {it.qty}× {it.productName}
                      </span>
                      <span className="font-mono-nums font-bold text-[#311309]">
                        {formatRupiah(it.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-1.5 border-t border-[#311309]/10 flex justify-between font-headline font-black text-sm text-[#311309]">
                  <span>Total Pesanan</span>
                  <span className="font-mono-nums">{formatRupiah(verificationResult.order.totalPrice)}</span>
                </div>
              </div>
            )}

            {verificationResult.state === 'VALID_PENDING' && (
              <div className="flex justify-end">
                {readOnlyMonitoring ? (
                  <span className="px-3 py-2 rounded-xl bg-[#FFF8E1] border border-[#311309]/15 text-xs font-headline font-bold text-[#5C4033]">
                    Mode Monitoring • Verifikasi hanya oleh Staf Outlet
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid="order-verify-confirm-btn"
                    onClick={handleConfirmOrderVerification}
                    disabled={isConfirmingVerify}
                    className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-lg">verified</span>
                    <span>
                      {isConfirmingVerify
                        ? 'Memverifikasi & Memotong Stok...'
                        : 'Verifikasi & Selesaikan Pesanan (Potong Stok)'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SUCCESS ANIMATION FEEDBACK AFTER CLICKING "BARANG SUDAH DITERIMA" */}
      {confirmedReceiptFeedback && (
        <div
          data-testid="stock-confirmed-toast"
          role="status"
          className="no-print bg-emerald-600 text-white rounded-2xl p-4 shadow-md flex items-center gap-3 animate-pulse"
        >
          <span className="material-symbols-outlined text-2xl shrink-0">task_alt</span>
          <p className="font-headline font-bold text-xs sm:text-sm">{confirmedReceiptFeedback}</p>
        </div>
      )}

      {/* INBOUND RECEIPT PANEL (ONLINE DRIVER DELIVERIES + BARANG SUDAH DITERIMA INDICATOR) */}
      <section
        data-testid="branch-pending-requests"
        className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#311309]/10">
          <div>
            <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
              Penerimaan Stok Masuk (Driver Online) — {activeOutlet.name.replace('Outlet ', '')}
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Pengiriman dari Dapur Utama dikirim menggunakan <strong>Driver Online</strong>. Klik tombol <strong>Barang Sudah Diterima</strong> sebagai indikator barang fisik telah sampai di outlet.
            </p>
          </div>
          <span className="font-mono-nums text-xs font-bold px-3 py-1 rounded-lg bg-[#FFF8E1] text-[#311309]">
            {pendingDispatches.length} kiriman masuk
          </span>
        </div>

        {pendingDispatches.length === 0 ? (
          <div className="py-6 text-center bg-[#FFFBEB] rounded-xl border border-[#311309]/10">
            <span className="material-symbols-outlined text-2xl text-emerald-600">check_circle</span>
            <p className="font-headline font-bold text-sm text-[#311309] mt-1">
              Tidak ada kiriman stok menunggu di {activeOutlet.name}
            </p>
            <p className="font-body text-xs text-[#5C4033] mt-0.5">
              Semua kiriman yang dikonfirmasi berstatus Diterima &amp; otomatis hilang dari antrian masuk.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingDispatches.map((log) => {
              const isInTransit = log.status === 'Dalam Perjalanan' || log.status === 'Tiba di Outlet';
              return (
                <div
                  key={log.id}
                  data-testid={`pending-stock-request-${log.id}`}
                  className={`p-4 rounded-xl border-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isInTransit
                      ? 'border-[#EA580C] bg-orange-50/50'
                      : 'border-[#FFCC00] bg-[#FFFDF7]'
                  }`}
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-nums font-bold text-xs text-[#311309]">
                        {log.id}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-md font-headline font-bold text-[11px] ${
                          isInTransit
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-[#FFCC00] text-[#311309]'
                        }`}
                      >
                        {isInTransit ? 'Dikirim Driver Online' : log.status}
                      </span>
                      <span className="text-xs text-[#5C4033]">{log.timestamp}</span>
                    </div>

                    <p className="font-headline font-extrabold text-sm sm:text-base text-[#311309]">
                      +{log.quantity} Box {log.productName}
                    </p>
                    <p className="font-body text-xs text-[#5C4033]">
                      Pengirim: <strong className="text-[#311309]">{log.fromOutletOrKitchen}</strong> • Driver Online: <strong className="text-[#311309]">{log.courierName}</strong>
                    </p>

                    {/* Live Progress Indicator */}
                    <div className="flex items-center gap-2 text-[11px] font-headline font-bold pt-1">
                      <span className="text-emerald-700">1. Disiapkan Dapur</span>
                      <span className="text-[#5C4033]">&rarr;</span>
                      <span className={isInTransit ? 'text-emerald-700' : 'text-[#EA580C]'}>
                        2. Dikirim Driver Online
                      </span>
                      <span className="text-[#5C4033]">&rarr;</span>
                      <span className="text-[#EA580C]">
                        3. Konfirmasi Outlet
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-stretch lg:items-end gap-1.5 shrink-0">
                    {readOnlyMonitoring ? (
                      <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFF8E1] border border-[#311309]/15 text-[#5C4033] font-headline font-bold text-xs">
                        <span className="material-symbols-outlined text-sm">visibility</span>
                        <span>Monitoring • Aksi Khusus Staf Outlet</span>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          data-testid={`confirm-stock-received-${log.id}`}
                          onClick={() => handleConfirmStockReceived(log)}
                          className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl font-headline font-extrabold text-xs sm:text-sm bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-md active:scale-95 cursor-pointer transition-all"
                        >
                          <span className="material-symbols-outlined text-lg">verified</span>
                          <span>Barang Sudah Diterima</span>
                        </button>
                        <span className="text-[11px] font-body text-[#5C4033] text-center lg:text-right">
                          Klik sebagai indikator stok telah diterima di outlet
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LIVE INVENTORY PANEL (BRANCH-FILTERED WITH REORDER POINTS) */}
      <section
        data-testid="branch-inventory-table"
        className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#311309]/10">
          <div>
            <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
              Stok Cabang Langsung — {activeOutlet.name.replace('Outlet ', '')}
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Batas stok real-time, titik pesan ulang, dan target kapasitas khusus untuk {activeOutlet.name}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setInventoryFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-headline font-bold text-xs cursor-pointer transition-colors ${
                inventoryFilter === 'all'
                  ? 'bg-[#311309] text-[#FFCC00]'
                  : 'bg-[#FFF8E1] text-[#311309]'
              }`}
            >
              Semua Varian ({inventoryRows.length})
            </button>
            <button
              type="button"
              onClick={() => setInventoryFilter('restock')}
              className={`px-3 py-1.5 rounded-lg font-headline font-bold text-xs cursor-pointer transition-colors ${
                inventoryFilter === 'restock'
                  ? 'bg-[#EA580C] text-white'
                  : 'bg-[#FFF8E1] text-[#311309]'
              }`}
            >
              Menipis / Habis ({restockItems.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#311309]/15 text-xs font-headline font-extrabold uppercase tracking-wider text-[#5C4033]">
                <th className="py-3 pr-4">Varian Rasa</th>
                <th className="py-3 px-3">Kategori</th>
                <th className="py-3 px-3 text-right">Jumlah Stok</th>
                <th className="py-3 px-3 text-right">Batas Minimum</th>
                <th className="py-3 px-3 text-right">Kapasitas Penuh</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 text-right">
                  {readOnlyMonitoring ? 'Pemantauan' : 'Atur Cepat'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#311309]/10">
              {displayedInventory.map((row) => {
                const isJustIncremented =
                  recentIncrement !== null &&
                  row.productName.toLowerCase() === recentIncrement.productName.toLowerCase();

                return (
                  <tr
                    key={row.productId}
                    data-testid={`inventory-row-${row.productId}`}
                    className={`transition-colors duration-500 ${
                      isJustIncremented ? 'bg-emerald-100/90 animate-pulse' : 'hover:bg-[#FFFDF5]'
                    }`}
                  >
                    <td className="py-3 pr-4 font-headline font-bold text-[#311309]">
                      <div className="flex items-center gap-2">
                        <span>{row.productName}</span>
                        {isJustIncremented && recentIncrement && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-mono-nums text-[10px] font-black">
                            +{recentIncrement.quantity} box
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs uppercase tracking-wide text-[#5C4033] font-medium">
                      {row.category}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums font-bold text-[#311309]">
                      {row.stock} box
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-xs font-semibold text-[#5C4033]">
                      {row.minAlertThreshold} box
                    </td>
                    <td className="py-3 px-3 text-right font-mono-nums text-xs text-[#5C4033]">
                      {row.maxCapacity} box
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md font-headline font-bold text-[11px] ${
                          row.status === 'Out of Stock'
                            ? 'bg-amber-900 text-white'
                            : row.status === 'Low Stock'
                            ? 'bg-[#FFCC00] text-[#311309]'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {row.status === 'Out of Stock'
                          ? 'Stok Habis'
                          : row.status === 'Low Stock'
                          ? 'Stok Menipis'
                          : 'Tersedia'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {readOnlyMonitoring ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF8E1] border border-[#311309]/10 font-mono-nums text-xs font-bold text-[#5C4033]">
                          Hanya Lihat
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 bg-[#FFF8E1] p-1 rounded-lg border border-[#311309]/15">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStock(activeOutlet.id, row.productId, Math.max(0, row.stock - 1))
                            }
                            className="w-6 h-6 rounded-md bg-white text-[#311309] font-bold text-xs hover:bg-stone-100 cursor-pointer"
                            aria-label={`Kurangi stok untuk ${row.productName}`}
                          >
                            -
                          </button>
                          <span className="font-mono-nums font-bold text-xs w-6 text-center text-[#311309]">
                            {row.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStock(activeOutlet.id, row.productId, row.stock + 1)
                            }
                            className="w-6 h-6 rounded-md bg-[#EA580C] text-white font-bold text-xs hover:bg-[#C2410C] cursor-pointer"
                            aria-label={`Tambah stok untuk ${row.productName}`}
                          >
                            +
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* LIVE ORDERS FEED (BRANCH-FILTERED) */}
      <section
        data-testid="live-orders-feed"
        className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#311309]/10">
          <div>
            <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
              Pesanan Langsung — {activeOutlet.name.replace('Outlet ', '')}
            </h2>
            <p className="font-body text-xs text-[#5C4033]">
              Menampilkan pesanan khusus untuk {activeOutlet.name}
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: `Semua (${branchOrders.length})` },
                { id: 'pending', label: 'Menunggu Verifikasi' },
                { id: 'Diproses', label: 'Diproses' },
                { id: 'Siap', label: 'Siap' },
                { id: 'completed', label: 'Selesai' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOrderStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-headline font-bold text-xs shrink-0 transition-colors cursor-pointer ${
                  orderStatusFilter === tab.id
                    ? 'bg-[#311309] text-[#FFCC00]'
                    : 'bg-[#FFF8E1] text-[#311309] hover:bg-[#FFCC00]/40'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-10 text-center bg-[#FFFBEB] rounded-xl border border-[#311309]/10">
            <span className="material-symbols-outlined text-3xl text-[#5C4033]/50">inbox</span>
            <p className="font-headline font-bold text-sm text-[#311309] mt-1">
              Belum ada pesanan masuk untuk {activeOutlet.name}
            </p>
            <p className="font-body text-xs text-[#5C4033] mt-0.5">
              Pesanan yang masuk ke cabang ini akan langsung tampil di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order, idx) => {
              const orderCode = order.orderCode || order.id;
              const isPending = isOrderPendingVerification(order.status);
              const isCompleted = isOrderCompleted(order.status);
              const isCancelled = isOrderCancelled(order.status);

              return (
                <div
                  key={`${order.id}-${idx}`}
                  data-testid={`live-order-card-${order.id}`}
                  className="p-4 rounded-xl border border-[#311309]/15 bg-[#FFFDF7] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-nums font-bold text-sm text-[#311309]">
                        {orderCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-headline font-bold text-[11px] uppercase ${
                          isCompleted
                            ? 'bg-emerald-600 text-white'
                            : isCancelled
                            ? 'bg-stone-400 text-white'
                            : order.status === 'Diproses'
                            ? 'bg-[#FFCC00] text-[#311309]'
                            : order.status === 'Siap'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#EA580C] text-white'
                        }`}
                      >
                        {formatOrderStatusLabel(order.status)}
                      </span>
                      <span className="text-xs text-[#5C4033] font-medium">
                        {order.outletName} • {order.createdAt}
                      </span>
                    </div>

                    <p className="font-body text-sm font-bold text-[#311309]">
                      {order.customerName}{' '}
                      <span className="font-normal text-xs text-[#5C4033]">
                        ({order.customerPhone}) • {order.deliveryMode === 'delivery' ? 'Antar dengan Ojol' : 'Ambil di Outlet'} • {order.paymentMethod}
                      </span>
                    </p>

                    <p className="font-body text-xs text-[#5C4033]">
                      {order.items.map((it) => `${it.qty}× ${it.productName}`).join(', ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
                    <span className="font-mono-nums font-extrabold text-base text-[#311309] mr-1">
                      {formatRupiah(order.totalPrice)}
                    </span>

                    {!readOnlyMonitoring && isPending && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyCodeInput(orderCode);
                          void runOrderLookup(orderCode);
                        }}
                        className="btn-press px-3.5 py-2 bg-[#311309] hover:bg-[#4A1D0F] text-[#FFCC00] rounded-lg font-headline font-bold text-xs cursor-pointer"
                      >
                        Cek Kode
                      </button>
                    )}

                    {!readOnlyMonitoring && order.status === 'Baru' && (
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'Diproses')}
                        className="btn-press px-3.5 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-lg font-headline font-bold text-xs cursor-pointer"
                      >
                        Proses Pesanan
                      </button>
                    )}
                    {!readOnlyMonitoring && order.status === 'Diproses' && (
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'Siap')}
                        className="btn-press px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-headline font-bold text-xs cursor-pointer"
                      >
                        Tandai Siap
                      </button>
                    )}
                    {!readOnlyMonitoring && order.status === 'Siap' && (
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'Selesai')}
                        className="btn-press px-3.5 py-2 bg-[#311309] hover:bg-[#4A1D0F] text-[#FFCC00] rounded-lg font-headline font-bold text-xs cursor-pointer"
                      >
                        Selesai
                      </button>
                    )}
                    {readOnlyMonitoring && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#FFF8E1] border border-[#311309]/10 text-[11px] font-headline font-bold text-[#5C4033]">
                        Pemantauan
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {branchStockLogs.length > 0 && (
        <section className="no-print bg-white rounded-2xl p-5 sm:p-6 border border-[#311309]/10 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#311309]/10">
            <h2 className="font-headline font-black text-base text-[#311309]">
              Riwayat Mutasi Stok — {activeOutlet.name.replace('Outlet ', '')}
            </h2>
            <span className="font-mono-nums text-xs font-bold text-[#5C4033]">
              {branchStockLogs.length} catatan
            </span>
          </div>
          <div className="space-y-2">
            {branchStockLogs.slice(0, 8).map((log) => (
              <div
                key={String(log.id)}
                className="p-3 rounded-xl bg-[#FFFDF7] border border-[#311309]/10 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-headline font-bold text-[#311309] truncate">
                    {log.productName || log.productId}
                  </p>
                  <p className="text-[11px] text-[#5C4033] truncate">
                    {log.note || log.reason} {log.createdByName ? `• ${log.createdByName}` : ''}
                  </p>
                </div>
                <span
                  className={`font-mono-nums font-black px-2.5 py-1 rounded-lg shrink-0 ${
                    log.changeAmount >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-[#311309]'
                  }`}
                >
                  {log.changeAmount >= 0 ? `+${log.changeAmount}` : log.changeAmount} box
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PRINTABLE RESTOCK LIST MODAL */}
      {isRestockModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restock-modal-title"
        >
          <div className="print-only-sheet bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-[#311309]/15 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="no-print bg-[#FFCC00] px-6 py-4 flex items-center justify-between border-b border-[#311309]/15">
              <h3 id="restock-modal-title" className="font-headline font-black text-lg text-[#311309]">
                Daftar Restok — {activeOutlet.name}
              </h3>
              <button
                type="button"
                onClick={() => setIsRestockModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/85 hover:bg-white text-[#311309] flex items-center justify-center cursor-pointer"
                aria-label="Tutup daftar restok"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#311309]/15">
                <div>
                  <span className="font-headline font-black text-xl text-[#311309] block">
                    CHEESEHOLIC — DAFTAR RESTOK CABANG
                  </span>
                  <span className="text-xs text-[#5C4033]">
                    Cabang: <strong>{activeOutlet.name}</strong> ({activeOutlet.address})
                  </span>
                </div>
                <span className="font-mono-nums text-xs text-[#5C4033]">
                  {new Date().toLocaleDateString('id-ID')}
                </span>
              </div>

              {restockItems.length === 0 ? (
                <div className="p-6 text-center bg-emerald-50 rounded-xl border border-emerald-200">
                  <p className="font-headline font-bold text-sm text-emerald-900">
                    Seluruh 12 varian di {activeOutlet.name} saat ini aman di atas batas stok minimum.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#311309] text-xs font-headline font-extrabold uppercase text-[#311309]">
                      <th className="py-2 pr-3">Varian</th>
                      <th className="py-2 px-3 text-right">Stok Saat Ini</th>
                      <th className="py-2 px-3 text-right">Target Penuh</th>
                      <th className="py-2 pl-3 text-right">Jumlah Restok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {restockItems.map((item) => (
                      <tr key={item.productId}>
                        <td className="py-2.5 pr-3 font-headline font-bold text-[#311309]">
                          {item.productName}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-nums text-[#5C4033]">
                          {item.stock} box
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-nums text-[#5C4033]">
                          {item.maxCapacity} box
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono-nums font-extrabold text-[#EA580C]">
                          +{item.restockNeeded} box
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#311309] font-headline font-black text-[#311309]">
                      <td className="py-3" colSpan={3}>
                        Total Box yang Dikirim
                      </td>
                      <td className="py-3 text-right font-mono-nums text-[#EA580C]">
                        +{totalRestockNeeded} box
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            <div className="no-print px-6 py-4 bg-[#FFFBEB] border-t border-[#311309]/10 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsRestockModalOpen(false)}
                className="btn-press px-4 py-2 rounded-xl bg-white border border-[#311309]/15 font-headline font-bold text-xs text-[#311309] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                data-testid="confirm-print-btn"
                onClick={() => window.print()}
                className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-xs cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-base">print</span>
                <span>Cetak Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
