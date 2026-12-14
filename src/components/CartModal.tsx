import React, { useState, useEffect } from 'react';
import { Product, Outlet, formatRupiah, calculateOrderTotals } from '../utils/orderCalculator';
import { VariantStock } from '../utils/inventoryManager';
import { BRANCH_OPTIONS, canCheckoutWithBranch, normalizeBranchId, findOutletByBranchId } from '../utils/branchFilter';
import {
  DirectOrder,
  DeliveryMode,
  PaymentMethod,
  generateBranchOrderCode,
} from '../utils/orderManager';
import { BANK_ACCOUNTS } from '../data/cheeseholicData';
import { DessertImage } from './DessertImage';
import { saveReceiptToGallery } from '../utils/receiptGenerator';

interface CartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: Record<string, number>;
  products: Product[];
  outlets: Outlet[];
  selectedOutletId: string;
  setSelectedOutletId: (id: string) => void;
  inventoryState: Record<string, Record<string, VariantStock>>;
  updateQty: (productId: string, delta: number) => void;
  clearCart: () => void;
  onOrderCreated: (order: DirectOrder) => Promise<DirectOrder | null> | void;
  onProceedToDirectOrder: () => void;
}

export const CartModal: React.FC<CartModalProps> = ({
  isOpen,
  onClose,
  cart,
  products,
  outlets,
  selectedOutletId,
  setSelectedOutletId,
  inventoryState,
  updateQty,
  clearCart,
  onOrderCreated,
}) => {
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('takeaway');
  const [address, setAddress] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [submittedOrder, setSubmittedOrder] = useState<DirectOrder | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [copiedBank, setCopiedBank] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [qrImgFailed, setQrImgFailed] = useState<boolean>(false);
  const [isSavingReceipt, setIsSavingReceipt] = useState<boolean>(false);
  const [receiptSavedLabel, setReceiptSavedLabel] = useState<string | null>(null);
  const [receiptActionError, setReceiptActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSubmittedOrder(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totals = calculateOrderTotals(cart, products);
  const normalizedId = normalizeBranchId(selectedOutletId);
  const branchSelected = canCheckoutWithBranch(cart, normalizedId);
  const selectedOutletObj = findOutletByBranchId(outlets, normalizedId);
  const branchStocks = normalizedId ? inventoryState[normalizedId] || {} : {};

  // Check stock constraints for selected branch
  const stockIssues = normalizedId
    ? totals.items.filter((item) => {
        const available = branchStocks[item.product.id]?.stock ?? 0;
        return item.qty > available;
      })
    : [];

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!branchSelected || !selectedOutletObj) return;
    if (stockIssues.length > 0) {
      const first = stockIssues[0];
      const avail = branchStocks[first.product.id]?.stock ?? 0;
      setCheckoutError(
        `Stok ${first.product.name} di ${selectedOutletObj.name} tersisa ${avail} box (keranjang Anda ${first.qty} box).`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const generatedCode = generateBranchOrderCode(normalizedId);
      const newOrder: DirectOrder = {
        id: generatedCode,
        orderCode: generatedCode,
        createdAt: `Hari ini (${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB)`,
        createdAtIso: new Date().toISOString(),
        outletId: normalizedId,
        outletName: selectedOutletObj.name,
        customerName: customerName.trim() || 'Pelanggan Online',
        customerPhone: customerPhone.trim() || '0812-0000-0000',
        deliveryMode,
        address: deliveryMode === 'delivery' ? (address.trim() || 'Bandar Lampung') : undefined,
        paymentMethod,
        paymentStatus:
          paymentMethod === 'Tunai di Outlet' || paymentMethod === 'Tunai'
            ? 'Bayar di Tempat'
            : 'Menunggu Verifikasi',
        items: totals.items.map((i) => ({
          productId: i.product.id,
          productName: i.product.name,
          qty: i.qty,
          price: i.product.price,
          subtotal: i.subtotal,
          image: i.product.image,
        })),
        totalQty: totals.totalQty,
        totalPrice: totals.totalPrice,
        status: 'PENDING_VERIFICATION',
        readByOutlet: false,
      };

      const persisted = await onOrderCreated(newOrder);
      clearCart();
      setSubmittedOrder(persisted || newOrder);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Gagal mengirim pesanan. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseDrawer = () => {
    setSubmittedOrder(null);
    setCheckoutError(null);
    setReceiptSavedLabel(null);
    setReceiptActionError(null);
    onClose();
  };

  const handlePrintReceipt = () => {
    if (typeof window === 'undefined') return;
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  const handleSaveReceiptToGallery = async () => {
    if (!submittedOrder || isSavingReceipt) return;
    setIsSavingReceipt(true);
    setReceiptActionError(null);
    try {
      const outcome = await saveReceiptToGallery(submittedOrder);
      setReceiptSavedLabel(
        outcome.method === 'share' ? 'Dibagikan / Tersimpan ✓' : 'Struk Tersimpan ✓'
      );
      setTimeout(() => setReceiptSavedLabel(null), 3500);
    } catch (err) {
      setReceiptActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan gambar struk.'
      );
    } finally {
      setIsSavingReceipt(false);
    }
  };

  return (
    <div
      className={`${
        submittedOrder ? 'receipt-modal-backdrop' : 'no-print'
      } fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end animate-in fade-in duration-200`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-drawer-title"
    >
      <div className="no-print flex-1" onClick={handleCloseDrawer} aria-hidden="true" />

      <aside className="receipt-drawer-shell bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-[#311309]/15 animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="no-print bg-[#FFCC00] px-5 py-4 flex items-center justify-between border-b border-[#311309]/15 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[#311309] text-2xl">
              {submittedOrder ? 'receipt_long' : 'shopping_bag'}
            </span>
            <div>
              <h3
                id="checkout-drawer-title"
                className="font-headline font-black text-lg text-[#311309] leading-tight"
              >
                {submittedOrder ? 'Bukti Pemesanan' : 'Keranjang Pesanan'}
              </h3>
              <p className="text-xs font-body text-[#311309]/80 font-medium tabular-nums">
                {submittedOrder
                  ? submittedOrder.outletName
                  : `${totals.totalQty} box dipilih • Rp 25.000 / box`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseDrawer}
            className="w-9 h-9 rounded-xl bg-white/85 hover:bg-white text-[#311309] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup keranjang pesanan"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* BUKTI PEMESANAN SCREEN */}
        {submittedOrder ? (
          <div
            data-testid="order-receipt-screen"
            className="flex-1 p-5 sm:p-6 overflow-y-auto flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              {/* Print-only Official Brand Header */}
              <div className="hidden print:block text-center pb-3 border-b border-dashed border-[#311309]/30">
                <p className="font-headline font-black text-xl text-[#311309] tracking-tight">
                  CHEESEHOLIC
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C4033]">
                  Struk Pemesanan Resmi • {submittedOrder.outletName}
                </p>
                <p className="text-[10px] text-[#5C4033] mt-0.5">{submittedOrder.createdAt}</p>
              </div>

              <div className="text-center space-y-2">
                <div className="no-print w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-3xl">verified</span>
                </div>
                <span className="inline-block px-3 py-1 rounded-md bg-[#FFF8E1] border border-[#FFCC00] font-headline font-extrabold text-[11px] uppercase tracking-wider text-[#B45309]">
                  MENUNGGU VERIFIKASI OUTLET
                </span>
              </div>

              {/* Large Clear Order Code Box */}
              <div className="p-5 rounded-2xl bg-[#311309] text-white text-center space-y-2 border-2 border-[#FFCC00] shadow-md print:bg-white print:text-[#311309] print:border-[#311309] print:shadow-none">
                <span className="text-[11px] font-headline font-bold uppercase tracking-widest text-[#FFCC00] print:text-[#311309] block">
                  KODE PESANAN ANDA
                </span>
                <p
                  data-testid="receipt-order-code"
                  className="font-mono font-black text-3xl sm:text-4xl tracking-widest text-white print:text-[#311309] select-all"
                >
                  {submittedOrder.orderCode || submittedOrder.id}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(submittedOrder.orderCode || submittedOrder.id)
                      .catch(() => {});
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2500);
                  }}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFCC00] text-[#311309] font-headline font-bold text-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">content_copy</span>
                  <span>{copiedCode ? 'Kode Tersalin ✓' : 'Salin Kode Pesanan'}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-[#311309] flex items-start gap-2.5">
                <span className="material-symbols-outlined text-lg text-[#EA580C] shrink-0">
                  qr_code_scanner
                </span>
                <p className="leading-relaxed">
                  Tunjukkan <strong>Kode Pesanan</strong> di atas kepada kasir/pegawai di{' '}
                  <strong>{submittedOrder.outletName}</strong> untuk verifikasi &amp; pengambilan pesanan.
                </p>
              </div>

              {/* Receipt Order Summary */}
              <div className="p-4 rounded-2xl bg-[#FFFDF5] border border-[#311309]/15 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C4033]">Cabang Tujuan</span>
                  <span className="font-headline font-bold text-[#311309] text-right">
                    {submittedOrder.outletName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C4033]">Pemesan</span>
                  <span className="font-bold text-[#311309] text-right">
                    {submittedOrder.customerName} ({submittedOrder.customerPhone})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C4033]">Pembayaran</span>
                  <span className="font-bold text-emerald-700 text-right">
                    {submittedOrder.paymentMethod}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C4033]">Pengambilan</span>
                  <span className="font-bold text-[#311309] text-right">
                    {submittedOrder.deliveryMode === 'delivery'
                      ? 'Antar dengan Ojol'
                      : 'Ambil di Outlet'}
                  </span>
                </div>

                <div className="pt-2 border-t border-[#311309]/10 space-y-1">
                  <span className="font-headline font-bold text-[#311309] block">
                    Ringkasan Menu ({submittedOrder.totalQty} Box)
                  </span>
                  {submittedOrder.items.map((it) => (
                    <div key={it.productId} className="flex justify-between text-[#5C4033]">
                      <span>
                        {it.qty}× {it.productName}
                      </span>
                      <span className="font-mono-nums font-bold text-[#311309]">
                        {formatRupiah(it.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-[#311309]/15 flex justify-between items-center text-sm font-headline font-black text-[#311309]">
                  <span>Total Bayar</span>
                  <span className="font-mono-nums text-base text-[#EA580C]">
                    {formatRupiah(submittedOrder.totalPrice)}
                  </span>
                </div>
              </div>
            </div>

            <div className="no-print space-y-2.5 shrink-0">
              {receiptActionError && (
                <p role="alert" className="text-xs font-bold text-rose-700 text-center">
                  {receiptActionError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="print-receipt-btn"
                  onClick={handlePrintReceipt}
                  className="btn-press py-2.5 px-3 rounded-xl bg-white hover:bg-[#FFF8E1] text-[#311309] border border-[#311309]/25 font-headline font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">print</span>
                  <span>Cetak Struk</span>
                </button>

                <button
                  type="button"
                  data-testid="save-receipt-gallery-btn"
                  disabled={isSavingReceipt}
                  onClick={handleSaveReceiptToGallery}
                  className="btn-press py-2.5 px-3 rounded-xl bg-[#311309] hover:bg-[#4A1D0F] disabled:opacity-60 text-[#FFCC00] font-headline font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">
                    {receiptSavedLabel ? 'check_circle' : 'download'}
                  </span>
                  <span>
                    {isSavingReceipt
                      ? 'Menyimpan...'
                      : receiptSavedLabel || 'Simpan ke Galeri'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCloseDrawer}
                className="btn-press w-full py-3.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-sm cursor-pointer"
              >
                Selesai &amp; Kembali ke Etalase
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Forced Branch Selection Dropdown */}
              <div className="p-4 rounded-2xl bg-[#FFF8E1] border-2 border-[#FFCC00] space-y-2">
                <label
                  htmlFor="checkout-branch-select"
                  className="block font-headline font-extrabold text-xs uppercase tracking-wider text-[#311309]"
                >
                  Pilih Cabang Outlet Tujuan (Wajib) *
                </label>
                <select
                  id="checkout-branch-select"
                  data-testid="checkout-branch-select"
                  value={normalizedId}
                  onChange={(e) => {
                    setCheckoutError(null);
                    setSelectedOutletId(e.target.value);
                  }}
                  className="w-full bg-white text-[#311309] font-headline font-bold text-sm px-3.5 py-2.5 rounded-xl border border-[#311309]/25 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  <option value="">-- Pilih cabang outlet --</option>
                  {BRANCH_OPTIONS.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.shortName} — {branch.label}
                    </option>
                  ))}
                </select>
                {!normalizedId ? (
                  <p className="text-xs font-medium text-[#B45309] flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">info</span>
                    <span>Pilih Kedaton, Pahoman, UIN, Korpri, atau Navara untuk cek stok &amp; checkout.</span>
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">check_circle</span>
                    <span>Stok real-time menyesuaikan {selectedOutletObj?.name}</span>
                  </p>
                )}
              </div>

              {/* Cart Items */}
              {totals.totalQty === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#FFF8E1] flex items-center justify-center text-[#EA580C]">
                    <span className="material-symbols-outlined text-3xl">remove_shopping_cart</span>
                  </div>
                  <p className="font-headline font-bold text-base text-[#311309]">
                    Keranjang Anda masih kosong
                  </p>
                  <p className="font-body text-xs text-[#5C4033] max-w-xs">
                    Tambahkan varian cheesecake favorit dari etalase (Rp 25.000/box) untuk melanjutkan pemesanan.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-headline font-bold text-xs uppercase tracking-wider text-[#5C4033]">
                      Item Pesanan ({totals.totalQty})
                    </span>
                    <button
                      type="button"
                      onClick={clearCart}
                      className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>

                  {totals.items.map((item) => {
                    const available = normalizedId ? branchStocks[item.product.id]?.stock ?? 0 : null;
                    const overStock = available !== null && item.qty > available;
                    return (
                      <div
                        key={item.product.id}
                        className={`flex items-center justify-between p-3 rounded-xl border gap-3 ${
                          overStock
                            ? 'bg-rose-50 border-rose-300'
                            : 'bg-[#FFFBEB] border-[#311309]/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <DessertImage
                            src={item.product.image}
                            alt={item.product.name}
                            accentColor={item.product.headerColor}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#311309]/10"
                          />
                          <div className="min-w-0">
                            <span className="font-headline font-bold text-sm text-[#311309] block truncate">
                              {item.product.name}
                            </span>
                            <span className="font-mono-nums text-xs text-[#5C4033] block">
                              Rp 25.000 × {item.qty}
                            </span>
                            {available !== null && (
                              <span
                                className={`font-mono-nums text-[11px] font-bold block ${
                                  overStock ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                              >
                                {overStock
                                  ? `Melebihi stok cabang (${available} box)`
                                  : `Stok cabang: ${available} box`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border border-[#311309]/15">
                            <button
                              type="button"
                              onClick={() => updateQty(item.product.id, -1)}
                              className="btn-press w-6 h-6 rounded-lg bg-[#FFF8E1] text-[#311309] flex items-center justify-center text-xs font-bold cursor-pointer"
                              aria-label={`Kurangi ${item.product.name}`}
                            >
                              -
                            </button>
                            <span className="font-mono-nums font-bold text-xs w-4 text-center">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              disabled={available !== null && item.qty >= available}
                              onClick={() => updateQty(item.product.id, 1)}
                              className="btn-press w-6 h-6 rounded-lg bg-[#EA580C] disabled:opacity-40 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
                              aria-label={`Tambah ${item.product.name}`}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Customer Details & Delivery/Payment */}
              {totals.totalQty > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('takeaway')}
                      className={`btn-press py-2 px-3 rounded-xl font-headline font-bold text-xs border cursor-pointer ${
                        deliveryMode === 'takeaway'
                          ? 'bg-[#311309] text-[#FFCC00] border-[#311309]'
                          : 'bg-white text-[#311309] border-[#311309]/15'
                      }`}
                    >
                      Ambil di Outlet
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('delivery')}
                      className={`btn-press py-2 px-3 rounded-xl font-headline font-bold text-xs border cursor-pointer ${
                        deliveryMode === 'delivery'
                          ? 'bg-[#311309] text-[#FFCC00] border-[#311309]'
                          : 'bg-white text-[#311309] border-[#311309]/15'
                      }`}
                    >
                      Antar dengan Ojol
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama Anda (opsional)"
                      className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                    />
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="No. WhatsApp / HP"
                      className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                    />
                  </div>

                  {deliveryMode === 'delivery' && (
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Alamat lengkap pengantaran ojol..."
                      className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                    />
                  )}

                  <select
                    value={paymentMethod}
                    onChange={(e) => {
                      setPaymentMethod(e.target.value as PaymentMethod);
                      setCopiedBank(false);
                    }}
                    aria-label="Metode pembayaran"
                    className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs font-semibold text-[#311309] bg-white focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    <option value="QRIS">QRIS Instan</option>
                    <option value="Transfer BCA">Transfer Bank BCA</option>
                    <option value="Transfer Mandiri">Transfer Bank Mandiri</option>
                    <option value="Tunai">Bayar Tunai di Outlet</option>
                  </select>

                  {paymentMethod === 'QRIS' && (
                    <div
                      data-testid="cart-qris-panel"
                      className="p-3.5 rounded-2xl bg-[#FFFDF5] border-2 border-[#FFCC00] flex items-center gap-3.5"
                    >
                      <div className="bg-white p-1.5 rounded-xl border border-[#311309]/15 shadow-xs shrink-0">
                        {!qrImgFailed ? (
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                              `CHEESEHOLIC_BDL_OFFICIAL_QRIS_${totals.totalPrice}`
                            )}`}
                            alt="QR Code QRIS Cheeseholic"
                            onError={() => setQrImgFailed(true)}
                            className="w-24 h-24 object-contain"
                          />
                        ) : (
                          <svg
                            viewBox="0 0 100 100"
                            className="w-24 h-24 text-[#311309]"
                            aria-label="QR Code QRIS Cheeseholic"
                          >
                            <rect width="100" height="100" fill="#fff" />
                            <path
                              fill="currentColor"
                              d="M8,8 h26 v26 h-26 z M14,14 v14 h14 v-14 z M18,18 h6 v6 h-6 z M66,8 h26 v26 h-26 z M72,14 v14 h14 v-14 z M76,18 h6 v6 h-6 z M8,66 h26 v26 h-26 z M14,72 v14 h14 v-14 z M18,76 h6 v6 h-6 z M42,10 h6 v6 h-6 z M52,10 h6 v10 h-6 z M42,22 h10 v6 h-10 z M40,38 h20 v6 h-20 z M10,42 h14 v6 h-14 z M30,42 h6 v14 h-6 z M44,48 h12 v12 h-12 z M64,42 h12 v6 h-12 z M82,42 h10 v10 h-10 z M62,56 h10 v8 h-10 z M78,58 h14 v6 h-14 z M42,66 h8 v12 h-8 z M56,68 h12 v8 h-12 z M74,70 h18 v8 h-18 z M42,84 h14 v8 h-14 z M64,82 h10 v10 h-10 z M80,82 h12 v10 h-12 z"
                            />
                          </svg>
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <span className="inline-block text-[10px] font-headline font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          QRIS RESMI • CHEESEHOLIC BDL
                        </span>
                        <p className="text-[11px] text-[#5C4033] leading-snug">
                          Pindai QR dengan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking.
                        </p>
                        <p className="text-xs font-headline font-black text-[#311309] font-mono-nums">
                          Nominal: {formatRupiah(totals.totalPrice)}
                        </p>
                      </div>
                    </div>
                  )}

                  {(paymentMethod === 'Transfer BCA' || paymentMethod === 'Transfer Mandiri') &&
                    (() => {
                      const targetBankName = paymentMethod === 'Transfer BCA' ? 'BCA' : 'MANDIRI';
                      const account =
                        BANK_ACCOUNTS.find((b) => b.bankName === targetBankName) || BANK_ACCOUNTS[0];
                      const cleanDigits = account.accountNumber.replace(/[^0-9]/g, '');
                      return (
                        <div
                          data-testid="cart-bank-panel"
                          className="p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block text-[10px] font-headline font-extrabold text-white px-2 py-0.5 rounded-md ${account.badgeColor}`}
                              >
                                BANK {account.bankName}
                              </span>
                              <p className="font-mono-nums font-black text-base text-[#311309] tracking-wider mt-1">
                                {account.accountNumber}
                              </p>
                              <p className="text-[11px] font-semibold text-[#5C4033]">
                                {account.accountHolder}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(cleanDigits).catch(() => {});
                                setCopiedBank(true);
                                setTimeout(() => setCopiedBank(false), 3000);
                              }}
                              className="btn-press py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-headline font-bold shrink-0 cursor-pointer"
                            >
                              {copiedBank ? 'Tersalin ✓' : 'Salin Rek'}
                            </button>
                          </div>
                          <div className="pt-1.5 border-t border-blue-200/70 flex items-center justify-between text-[11px]">
                            <span className="text-blue-900 font-medium">Total Transfer:</span>
                            <span className="font-headline font-black text-[#311309] font-mono-nums">
                              {formatRupiah(totals.totalPrice)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                  {(paymentMethod === 'Tunai' || paymentMethod === 'Tunai di Outlet') && (
                    <div
                      data-testid="cart-cash-panel"
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-[#5C4033] flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-base text-[#EA580C]">
                        payments
                      </span>
                      <span>Pembayaran tunai dilakukan saat kode diverifikasi di kasir outlet.</span>
                    </div>
                  )}

                  {checkoutError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-base shrink-0">error</span>
                      <span>{checkoutError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="p-5 bg-[#FFFBEB] border-t border-[#311309]/10 space-y-3 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-body text-xs font-semibold text-[#5C4033]">
                  Total ({totals.totalQty} Box)
                </span>
                <span className="font-headline font-black text-xl text-[#311309] font-mono-nums">
                  {formatRupiah(totals.totalPrice)}
                </span>
              </div>

              <button
                type="submit"
                data-testid="checkout-submit-btn"
                disabled={!branchSelected || stockIssues.length > 0 || isSubmitting}
                className={`btn-press w-full py-3.5 px-4 rounded-xl font-headline font-extrabold text-sm flex items-center justify-center gap-2 ${
                  branchSelected && stockIssues.length === 0 && !isSubmitting
                    ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-md cursor-pointer'
                    : 'bg-stone-300 text-stone-500 cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-lg">
                  {branchSelected ? 'shopping_cart_checkout' : 'lock'}
                </span>
                <span>
                  {totals.totalQty === 0
                    ? 'Pilih Menu Dahulu'
                    : !normalizedId
                    ? 'Pilih Cabang untuk Checkout'
                    : stockIssues.length > 0
                    ? 'Sesuaikan Qty dengan Stok'
                    : isSubmitting
                    ? 'Membuat Kode Pesanan...'
                    : `Pesan Sekarang • ${selectedOutletObj?.name.replace('Outlet ', '')}`}
                </span>
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
};
