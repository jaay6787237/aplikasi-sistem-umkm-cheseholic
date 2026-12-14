import React, { useState, useEffect } from 'react';
import { Product, Outlet, formatRupiah, calculateOrderTotals } from '../utils/orderCalculator';
import { BRANCH_OPTIONS, canCheckoutWithBranch, normalizeBranchId, findOutletByBranchId } from '../utils/branchFilter';
import { DirectOrder, DeliveryMode, PaymentMethod, generateOrderId } from '../utils/orderManager';
import { BANK_ACCOUNTS } from '../data/cheeseholicData';
import { DessertImage } from './DessertImage';

interface CartModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: Record<string, number>;
  products: Product[];
  outlets: Outlet[];
  selectedOutletId: string;
  setSelectedOutletId: (id: string) => void;
  updateQty: (productId: string, delta: number) => void;
  clearCart: () => void;
  onOrderCreated: (order: DirectOrder) => Promise<void> | void;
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
  const [copiedBank, setCopiedBank] = useState<boolean>(false);
  const [qrImgFailed, setQrImgFailed] = useState<boolean>(false);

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
  const branchSelected = canCheckoutWithBranch(cart, selectedOutletId);
  const selectedOutletObj = findOutletByBranchId(outlets, selectedOutletId);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchSelected || !selectedOutletObj) return;

    setIsSubmitting(true);
    try {
      const normalizedId = normalizeBranchId(selectedOutletId);
      const newOrder: DirectOrder = {
        id: generateOrderId(),
        createdAt: `Hari ini (${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB)`,
        outletId: normalizedId,
        outletName: selectedOutletObj.name,
        customerName: customerName.trim() || 'Pelanggan Online',
        customerPhone: customerPhone.trim() || '0812-0000-0000',
        deliveryMode,
        address: deliveryMode === 'delivery' ? (address.trim() || 'Bandar Lampung') : undefined,
        paymentMethod,
        paymentStatus: paymentMethod === 'Tunai di Outlet' ? 'Bayar di Tempat' : 'Menunggu Verifikasi',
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
        status: 'Baru',
        readByOutlet: false,
      };

      await onOrderCreated(newOrder);
      clearCart();
      setSubmittedOrder(newOrder);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseDrawer = () => {
    setSubmittedOrder(null);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-drawer-title"
    >
      {/* Backdrop click target */}
      <div className="flex-1" onClick={handleCloseDrawer} aria-hidden="true" />

      {/* Slide-over Checkout Drawer */}
      <aside className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-[#311309]/15 animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="bg-[#FFCC00] px-5 py-4 flex items-center justify-between border-b border-[#311309]/15 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[#311309] text-2xl">
              shopping_bag
            </span>
            <div>
              <h3
                id="checkout-drawer-title"
                className="font-headline font-black text-lg text-[#311309] leading-tight"
              >
                Keranjang Pesanan
              </h3>
              <p className="text-xs font-body text-[#311309]/80 font-medium tabular-nums">
                {totals.totalQty} box dipilih • Rp 25.000 / box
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

        {/* Success Confirmation View */}
        {submittedOrder ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-4xl">check_circle</span>
            </div>
            <div>
              <span className="font-mono-nums text-xs font-bold uppercase tracking-wider text-emerald-700">
                Pesanan Terkirim ke {submittedOrder.outletName}
              </span>
              <h4 className="font-headline font-black text-2xl text-[#311309] mt-1 font-mono-nums">
                {submittedOrder.id}
              </h4>
              <p className="font-body text-sm text-[#5C4033] mt-2">
                {submittedOrder.totalQty} box cheesecake ({formatRupiah(submittedOrder.totalPrice)}) kini sudah masuk ke dasbor cabang.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCloseDrawer}
              className="btn-press w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-sm cursor-pointer"
            >
              Kembali ke Etalase
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="flex-1 flex flex-col min-h-0">
            {/* Scrollable Cart + Form Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Cart Items */}
              {totals.totalQty === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#FFF8E1] flex items-center justify-center text-[#EA580C]">
                    <span className="material-symbols-outlined text-3xl">remove_shopping_cart</span>
                  </div>
                  <p className="font-headline font-bold text-base text-[#311309]">
                    Keranjang Anda masih kosong
                  </p>
                  <p className="font-body text-xs text-[#5C4033] max-w-xs">
                    Tambahkan varian cheesecake favorit dari etalase (Rp 25.000/box) untuk melanjutkan pemesanan ke cabang.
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

                  {totals.items.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between p-3 bg-[#FFFBEB] rounded-xl border border-[#311309]/10 gap-3"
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
                          <span className="font-mono-nums text-xs text-[#5C4033]">
                            Rp 25.000 × {item.qty}
                          </span>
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
                            onClick={() => updateQty(item.product.id, 1)}
                            className="btn-press w-6 h-6 rounded-lg bg-[#EA580C] text-white flex items-center justify-center text-xs font-bold cursor-pointer"
                            aria-label={`Tambah ${item.product.name}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* CRITICAL FEATURE: Forced Branch Selection Dropdown */}
              <div className="p-4 rounded-2xl bg-[#FFF8E1] border-2 border-[#FFCC00] space-y-2">
                <label
                  htmlFor="checkout-branch-select"
                  className="block font-headline font-extrabold text-xs uppercase tracking-wider text-[#311309]"
                >
                  Pilih Cabang Outlet (Wajib) *
                </label>
                <select
                  id="checkout-branch-select"
                  data-testid="checkout-branch-select"
                  value={normalizeBranchId(selectedOutletId)}
                  onChange={(e) => setSelectedOutletId(e.target.value)}
                  className="w-full bg-white text-[#311309] font-headline font-bold text-sm px-3.5 py-2.5 rounded-xl border border-[#311309]/25 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  <option value="">-- Pilih cabang outlet --</option>
                  {BRANCH_OPTIONS.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.shortName} — {branch.label}
                    </option>
                  ))}
                </select>
                {!selectedOutletId ? (
                  <p className="text-xs font-medium text-[#B45309] flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">info</span>
                    <span>Pilih Kedaton, Pahoman, UIN, Korpri, atau Navara untuk mengaktifkan checkout.</span>
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm">check_circle</span>
                    <span>Diproses oleh {selectedOutletObj?.name}</span>
                  </p>
                )}
              </div>

              {/* Compact Customer Details */}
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
                    <option value="Tunai di Outlet">Bayar Tunai di Outlet</option>
                  </select>

                  {/* Automatic Payment Instructions (QRIS QR Code / Bank Transfer Details) */}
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
                        <span className="inline-block text-[10px] font-headline font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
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

                  {(paymentMethod === 'Transfer BCA' || paymentMethod === 'Transfer Mandiri') && (() => {
                    const targetBankName = paymentMethod === 'Transfer BCA' ? 'BCA' : 'MANDIRI';
                    const account = BANK_ACCOUNTS.find((b) => b.bankName === targetBankName) || BANK_ACCOUNTS[0];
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

                  {paymentMethod === 'Tunai di Outlet' && (
                    <div
                      data-testid="cart-cash-panel"
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-[#5C4033] flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-base text-[#EA580C]">payments</span>
                      <span>Pembayaran tunai dilakukan saat pesanan diambil atau diterima.</span>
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
                disabled={!branchSelected || isSubmitting}
                className={`btn-press w-full py-3.5 px-4 rounded-xl font-headline font-extrabold text-sm flex items-center justify-center gap-2 ${
                  branchSelected && !isSubmitting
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
                    : !selectedOutletId
                    ? 'Pilih Cabang untuk Checkout'
                    : isSubmitting
                    ? 'Mengirim Pesanan...'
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
