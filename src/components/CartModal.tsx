import React, { useState, useEffect } from 'react';
import { Product, Outlet, formatRupiah, calculateOrderTotals } from '../utils/orderCalculator';
import { BRANCH_OPTIONS, canCheckoutWithBranch, normalizeBranchId, findOutletByBranchId } from '../utils/branchFilter';
import { DirectOrder, DeliveryMode, PaymentMethod, generateOrderId } from '../utils/orderManager';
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
                      Antar Kurir Cabang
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
                      placeholder="Alamat lengkap pengantaran..."
                      className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                    />
                  )}

                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-xl border border-[#311309]/15 text-xs font-semibold text-[#311309] bg-white focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    <option value="QRIS">QRIS Instan</option>
                    <option value="Transfer BCA">Transfer Bank BCA</option>
                    <option value="Transfer Mandiri">Transfer Bank Mandiri</option>
                    <option value="Tunai di Outlet">Bayar Tunai di Outlet</option>
                  </select>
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
