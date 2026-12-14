import React, { useState } from 'react';
import { Product, Outlet } from '../utils/orderCalculator';
import { VariantStock } from '../utils/inventoryManager';
import { BRANCH_OPTIONS, normalizeBranchId, findOutletByBranchId } from '../utils/branchFilter';
import { getBranchCode } from '../utils/orderManager';
import { DessertImage } from './DessertImage';
import { HalalIndonesiaLogo } from './HalalIndonesiaLogo';
import { useParallax } from '../hooks/useParallax';

interface MenuStorefrontScreenProps {
  products: Product[];
  outlets: Outlet[];
  cart: Record<string, number>;
  updateQty: (productId: string, delta: number) => void;
  selectedOutletId: string;
  setSelectedOutletId: (id: string) => void;
  inventoryState: Record<string, Record<string, VariantStock>>;
  onOpenCheckoutDrawer: () => void;
  onGoToCabang: () => void;
  onGoToAdmin: () => void;
  isStaffLoggedIn?: boolean;
  isLoading?: boolean;
}

export const MenuStorefrontScreen: React.FC<MenuStorefrontScreenProps> = ({
  products,
  outlets,
  cart,
  updateQty,
  selectedOutletId,
  setSelectedOutletId,
  inventoryState,
  onOpenCheckoutDrawer,
  onGoToCabang,
  onGoToAdmin,
  isStaffLoggedIn = false,
  isLoading = false,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [branchPromptHighlight, setBranchPromptHighlight] = useState<boolean>(false);
  const {
    rootRef,
    bandRef,
    tiltCardRef,
    handleCardPointerMove,
    handleCardPointerLeave,
  } = useParallax();

  const normalizedOutletId = normalizeBranchId(selectedOutletId);
  const selectedOutlet = normalizedOutletId
    ? findOutletByBranchId(outlets, normalizedOutletId)
    : undefined;
  const branchStocks = normalizedOutletId ? inventoryState[normalizedOutletId] || {} : {};

  const filteredProducts = products.filter((item) => {
    const matchesCategory =
      selectedCategory === 'all' || item.category === selectedCategory;

    const query = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.subtitle.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  const scrollToGrid = () => {
    const el = document.getElementById('dessert-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const promptBranchSelection = () => {
    setBranchPromptHighlight(true);
    const el = document.getElementById('storefront-branch-selector');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => setBranchPromptHighlight(false), 2000);
  };

  const spotlightProducts = products.slice(0, 4);

  return (
    <div ref={rootRef} className="flex flex-col w-full bg-[#FFCC00] min-h-screen overflow-x-clip">
      {/* FOCUSED CHEESECAKE HERO WITH MULTI-DEPTH PARALLAX */}
      <section
        data-testid="parallax-hero-stage"
        className="relative w-full bg-[#FFCC00] px-4 sm:px-6 py-10 lg:py-16 border-b border-[#311309]/10 overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-white/15 blur-xs"
          style={{ transform: 'translate3d(0, var(--parallax-medium, 0px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute top-12 -right-20 w-80 h-80 rounded-full bg-[#EA580C]/10"
          style={{ transform: 'translate3d(0, var(--parallax-fast, 0px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none hidden lg:block absolute bottom-8 left-[42%] w-14 h-14 rounded-2xl border-2 border-[#311309]/15 rotate-12 bg-white/20"
          style={{ transform: 'translate3d(0, calc(var(--parallax-fast, 0px) * -0.5), 0) rotate(12deg)' }}
        />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div
            className="parallax-layer lg:col-span-7 flex flex-col items-start gap-4"
            style={{ transform: 'translate3d(0, calc(var(--parallax-slow, 0px) * -0.45), 0)' }}
          >
            <span className="text-mask-wrap">
              <span
                className="text-mask-reveal font-headline font-bold text-xs tracking-widest uppercase text-[#311309]/80"
                style={{ '--mask-delay': '0ms' } as React.CSSProperties}
              >
                CHEESECAKE BOX SPESIAL BANDAR LAMPUNG · 5 CABANG BUKA TIAP HARI
              </span>
            </span>

            <h1 className="text-mask-wrap font-headline font-black text-4xl sm:text-5xl lg:text-[3.75rem] text-[#311309] leading-[1.06] tracking-tight text-balance max-w-2xl">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '70ms' } as React.CSSProperties}
              >
                Cheesecake Box Lumer di Mulut, Segar Setiap Pagi.
              </span>
            </h1>

            <p className="text-mask-wrap font-body text-base sm:text-lg text-[#311309]/85 max-w-xl leading-relaxed">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '140ms' } as React.CSSProperties}
              >
                Pilih cabang outlet terdekat, pesan online dalam hitungan detik, dan ambil di lokasi dengan{' '}
                <strong className="font-bold text-[#311309]">Kode Pesanan Unik</strong>. Harga rata{' '}
                <strong className="font-bold text-[#311309]">Rp 25.000</strong> untuk semua 12 varian.
              </span>
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={scrollToGrid}
                className="btn-press inline-flex items-center gap-2 px-6 py-3.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-sm sm:text-base shadow-md cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Pilih Cabang &amp; Menu</span>
                <span className="material-symbols-outlined text-lg">arrow_downward</span>
              </button>

              <button
                type="button"
                onClick={onOpenCheckoutDrawer}
                className="btn-press inline-flex items-center gap-2 px-5 py-3.5 bg-white hover:bg-[#FFFDF5] text-[#311309] rounded-xl font-headline font-bold text-sm sm:text-base border border-[#311309]/15 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-lg text-[#EA580C]">
                  shopping_bag
                </span>
                <span>Buka Keranjang Pesanan</span>
              </button>
            </div>

            {/* Clean Typographic Value Bar */}
            <div className="grid grid-cols-3 gap-6 pt-5 border-t border-[#311309]/15 w-full max-w-lg">
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  Rp 25rb
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  Harga rata / box
                </span>
              </div>
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  12
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  Varian rasa spesial
                </span>
              </div>
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  5
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  Cabang kota
                </span>
              </div>
            </div>
          </div>

          {/* Focused Single Hero Photography Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div
              ref={tiltCardRef}
              onMouseMove={handleCardPointerMove}
              onMouseLeave={handleCardPointerLeave}
              className="parallax-card-3d relative w-full max-w-md bg-white rounded-3xl p-3.5 shadow-xl border border-[#311309]/10 group"
            >
              <div
                className="parallax-layer hidden sm:block absolute -top-5 -right-5 z-20 w-20 h-20 rounded-2xl overflow-hidden border-4 border-white shadow-lg rotate-6 pointer-events-none"
                style={{ transform: 'translate3d(0, calc(var(--parallax-fast, 0px) * -0.4), 0) rotate(6deg)' }}
              >
                <DessertImage
                  src={products[2]?.image || ''}
                  alt="Choco Cheese preview"
                  accentColor="#4E2A1A"
                  loading="eager"
                  className="w-full h-full"
                />
              </div>

              <div className="aspect-[4/3] rounded-2xl overflow-hidden">
                <DessertImage
                  src={products[0]?.image || ''}
                  alt="Cheeseholic Lotus Biscoff Signature Box"
                  accentColor="#D01923"
                  loading="eager"
                  className="w-full h-full image-parallax-layer"
                  imgClassName="transition-transform duration-300 group-hover:scale-105"
                  style={{ transform: 'scale(1.08) translate3d(0, calc(var(--parallax-slow, 0px) * -0.25), 0)' }}
                />
              </div>
              <div className="pt-3.5 pb-1 px-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C] block font-headline">
                    TERLARIS #1
                  </span>
                  <h2 className="font-headline font-black text-lg text-[#311309]">
                    Box Lotus Biscoff
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#FFCC00] text-[#311309] font-mono-nums font-black text-sm">
                  Rp 25rb
                </span>
              </div>

              <div
                className="parallax-layer hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#311309] text-[#FFCC00] text-xs font-headline font-bold shadow-lg absolute -bottom-4 -left-4 pointer-events-none"
                style={{ transform: 'translate3d(0, calc(var(--parallax-medium, 0px) * -0.35), 0)' }}
              >
                <span className="material-symbols-outlined text-sm">bakery_dining</span>
                <span>Krim Keju Segar Tiap Hari</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* E-COMMERCE DESSERT CATALOG + MANDATORY BRANCH OUTLET SELECTION */}
      <section id="dessert-catalog" className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-10 flex-1">
        <div className="flex flex-col gap-6">
          {/* STEP 1: CABANG OUTLET TUJUAN SELECTOR */}
          <div
            id="storefront-branch-selector"
            data-testid="storefront-branch-selector"
            className={`bg-white rounded-3xl p-5 sm:p-6 border-2 shadow-sm transition-all ${
              branchPromptHighlight
                ? 'border-[#EA580C] ring-4 ring-[#EA580C]/25'
                : !normalizedOutletId
                ? 'border-[#311309]/25'
                : 'border-[#311309]/15'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#311309]/10">
              <div>
                <span className="font-headline font-extrabold text-[11px] uppercase tracking-widest text-[#EA580C] block">
                  LANGKAH 1 · WAJIB PILIH OUTLET TUJUAN
                </span>
                <h2 className="font-headline font-black text-lg sm:text-xl text-[#311309]">
                  {selectedOutlet
                    ? `Stok Live: ${selectedOutlet.name} (${getBranchCode(selectedOutlet.id)})`
                    : 'Pilih Cabang Outlet Cheeseholic Tujuan Anda'}
                </h2>
                <p className="font-body text-xs text-[#5C4033] mt-0.5">
                  {selectedOutlet
                    ? `${selectedOutlet.address} · Jam buka ${selectedOutlet.hours}. Ketersediaan menu di bawah menyesuaikan stok outlet ini secara real-time.`
                    : 'Stok varian cheesecake berbeda di setiap cabang. Pilih salah satu cabang di bawah sebelum memilih menu.'}
                </p>
              </div>
              {selectedOutlet && (
                <button
                  type="button"
                  onClick={onOpenCheckoutDrawer}
                  className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#311309] text-[#FFCC00] rounded-xl font-headline font-bold text-xs shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">shopping_bag</span>
                  <span>Lanjut Checkout</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-4">
              {BRANCH_OPTIONS.map((branch) => {
                const isSelected = normalizedOutletId === branch.id;
                const branchInv = inventoryState[branch.id] || {};
                const totalBoxes = Object.values(branchInv).reduce((sum, v) => sum + v.stock, 0);
                const code = getBranchCode(branch.id);
                return (
                  <button
                    key={branch.id}
                    type="button"
                    data-testid={`storefront-branch-btn-${branch.id}`}
                    onClick={() => setSelectedOutletId(branch.id)}
                    className={`btn-press p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-[#311309] text-white border-[#311309] shadow-md'
                        : 'bg-[#FFFDF5] text-[#311309] border-[#311309]/10 hover:border-[#EA580C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono-nums text-[11px] font-black px-2 py-0.5 rounded-md ${
                          isSelected
                            ? 'bg-[#FFCC00] text-[#311309]'
                            : 'bg-[#FFF8E1] text-[#311309] border border-[#311309]/10'
                        }`}
                      >
                        {code}
                      </span>
                      {isSelected && (
                        <span className="material-symbols-outlined text-[#FFCC00] text-lg">
                          check_circle
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-headline font-extrabold text-sm block leading-tight">
                        {branch.shortName}
                      </span>
                      <span
                        className={`font-mono-nums text-[11px] font-semibold block mt-0.5 ${
                          isSelected ? 'text-[#FFCC00]/90' : 'text-[#5C4033]'
                        }`}
                      >
                        Total {totalBoxes} box siap
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Header & Search */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-mask-wrap">
                <span className="text-mask-reveal font-headline font-bold text-xs uppercase tracking-widest text-[#311309]/70">
                  LANGKAH 2 · ETALASE RESMI CHEESEHOLIC
                </span>
              </span>
              <h2 className="text-mask-wrap font-headline font-black text-2xl sm:text-3xl text-[#311309] tracking-tight mt-0.5">
                <span
                  className="text-mask-reveal"
                  style={{ '--mask-delay': '60ms' } as React.CSSProperties}
                >
                  Semua Varian Cheesecake — Rp 25.000 / Box
                </span>
              </h2>
            </div>

            <div className="relative w-full md:w-72">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#311309]/60 text-lg">
                search
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari varian rasa..."
                className="w-full bg-white text-[#311309] placeholder:text-[#311309]/50 text-xs sm:text-sm pl-10 pr-4 py-2.5 rounded-xl border border-[#311309]/15 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#311309]"
              />
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: 'all', label: 'Semua Varian (12)' },
              { id: 'best', label: 'Terlaris' },
              { id: 'choco', label: 'Cokelat' },
              { id: 'cheese', label: 'Keju & Buah' },
              { id: 'coffee', label: 'Kopi & Matcha' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`btn-press px-4 py-2 rounded-xl font-headline text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer border ${
                  selectedCategory === cat.id
                    ? 'bg-[#311309] text-[#FFCC00] border-[#311309] shadow-xs'
                    : 'bg-white text-[#311309] hover:bg-[#FFFDF5] border-[#311309]/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Clean Crisp Product Grid */}
          {isLoading ? (
            <div
              data-testid="catalog-skeleton-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
              aria-busy="true"
              aria-label="Memuat daftar varian cheesecake"
            >
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl overflow-hidden shadow-xs border border-[#311309]/10 flex flex-col"
                >
                  <div className="aspect-[4/3] skeleton-shimmer" />
                  <div className="p-4 space-y-3">
                    <div className="h-5 w-3/4 rounded-lg skeleton-shimmer" />
                    <div className="h-3 w-full rounded-md skeleton-shimmer" />
                    <div className="pt-3 border-t border-[#311309]/10 flex items-center justify-between">
                      <div className="h-4 w-20 rounded-md skeleton-shimmer" />
                      <div className="h-8 w-24 rounded-xl skeleton-shimmer" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 text-center border border-[#311309]/10 shadow-xs page-transition-enter">
              <p className="font-headline font-bold text-base text-[#311309]">
                Tidak ada varian yang cocok dengan &quot;{searchTerm}&quot;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedCategory('all');
                }}
                className="btn-press mt-3 px-4 py-2 bg-[#311309] text-[#FFCC00] rounded-xl font-headline font-bold text-xs cursor-pointer"
              >
                Atur Ulang Filter
              </button>
            </div>
          ) : (
            <div
              key={`${selectedCategory}-${normalizedOutletId || 'none'}`}
              className="page-transition-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
            >
              {filteredProducts.map((product, idx) => {
                const currentQty = cart[product.id] || 0;
                const stockSlot = normalizedOutletId ? branchStocks[product.id] : undefined;
                const availableStock = stockSlot ? stockSlot.stock : 0;
                const threshold = stockSlot ? stockSlot.minAlertThreshold : 5;
                const isOutOfStock = Boolean(normalizedOutletId && availableStock <= 0);
                const isLowStock = Boolean(
                  normalizedOutletId && availableStock > 0 && availableStock <= threshold
                );
                const parallaxRate = idx % 2 === 0 ? -0.14 : -0.22;

                return (
                  <article
                    key={product.id}
                    data-testid={`product-card-${product.id}`}
                    className={`card-interactive flex flex-col bg-white rounded-2xl overflow-hidden shadow-xs border border-[#311309]/10 group ${
                      isOutOfStock ? 'opacity-75' : ''
                    }`}
                  >
                    {/* Crisp 4:3 Dessert Photography */}
                    <div className="relative aspect-[4/3] bg-[#FFF8E1] overflow-hidden">
                      <DessertImage
                        src={product.image}
                        alt={product.name}
                        accentColor={product.headerColor}
                        className="w-full h-full image-parallax-layer"
                        imgClassName="group-hover:scale-105 transition-transform duration-300"
                        style={{
                          transform: `scale(1.1) translate3d(0, calc(var(--parallax-slow, 0px) * ${parallaxRate}), 0)`,
                        }}
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#311309]/90 text-[#FFCC00] font-mono-nums text-xs font-extrabold shadow-xs z-10">
                        Rp 25rb
                      </span>
                    </div>

                    {/* Card Details */}
                    <div className="p-4 flex flex-col justify-between flex-grow gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-headline font-extrabold text-base sm:text-lg text-[#311309] leading-tight">
                            {product.name}
                          </h3>
                        </div>
                        <p className="font-body text-xs text-[#5C4033] mt-1 line-clamp-2 leading-relaxed">
                          {product.subtitle}
                        </p>
                        {/* Clean inline stock state for chosen branch */}
                        <p
                          data-testid={`product-stock-${product.id}`}
                          className={`font-mono-nums text-xs font-bold mt-2 ${
                            !normalizedOutletId
                              ? 'text-[#5C4033]/75'
                              : isOutOfStock
                              ? 'text-rose-700'
                              : isLowStock
                              ? 'text-[#B45309]'
                              : 'text-emerald-700'
                          }`}
                        >
                          {!normalizedOutletId
                            ? 'Pilih cabang untuk lihat stok'
                            : isOutOfStock
                            ? 'Stok Habis di Cabang Ini'
                            : isLowStock
                            ? `Menipis · Sisa ${availableStock} box`
                            : `Stok Cabang: ${availableStock} box`}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#311309]/10 gap-2">
                        <span className="font-mono-nums font-bold text-sm text-[#311309]">
                          Rp 25.000
                        </span>

                        {!normalizedOutletId ? (
                          <button
                            type="button"
                            onClick={promptBranchSelection}
                            className="btn-press inline-flex items-center gap-1 px-3 py-2 bg-[#FFF8E1] hover:bg-[#FFCC00] text-[#311309] border border-[#311309]/20 rounded-xl font-headline font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">storefront</span>
                            <span>Pilih Cabang</span>
                          </button>
                        ) : isOutOfStock ? (
                          <span className="px-3 py-2 bg-stone-200 text-stone-600 rounded-xl font-headline font-bold text-xs whitespace-nowrap shrink-0">
                            Habis
                          </span>
                        ) : currentQty === 0 ? (
                          <button
                            type="button"
                            data-testid={`add-product-${product.id}`}
                            onClick={() => updateQty(product.id, 1)}
                            className="btn-press inline-flex items-center gap-1 px-3.5 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-bold text-xs cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">add</span>
                            <span>Tambah</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 bg-[#FFF8E1] px-2 py-1 rounded-xl border border-[#311309]/15">
                            <button
                              type="button"
                              onClick={() => updateQty(product.id, -1)}
                              className="btn-press w-6 h-6 rounded-lg bg-white text-[#311309] flex items-center justify-center text-sm font-bold shadow-xs cursor-pointer"
                              aria-label={`Kurangi ${product.name}`}
                            >
                              -
                            </button>
                            <span className="font-mono-nums font-bold text-xs w-4 text-center text-[#311309]">
                              {currentQty}
                            </span>
                            <button
                              type="button"
                              disabled={currentQty >= availableStock}
                              onClick={() => updateQty(product.id, 1)}
                              className="btn-press w-6 h-6 rounded-lg bg-[#EA580C] disabled:opacity-40 text-white flex items-center justify-center text-sm font-bold shadow-xs cursor-pointer"
                              aria-label={`Tambah ${product.name}`}
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* CRAFTSMANSHIP & MULTI-BRANCH PARALLAX STORY BAND */}
      <section
        ref={bandRef}
        data-testid="parallax-craft-band"
        className="relative w-full bg-[#311309] text-white py-14 px-4 sm:px-6 overflow-hidden border-t border-[#311309]"
      >
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -top-20 right-10 w-64 h-64 rounded-full bg-[#EA580C]/20"
          style={{ transform: 'translate3d(0, calc(var(--parallax-band, 0) * -45px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -bottom-24 left-8 w-56 h-56 rounded-full bg-[#FFCC00]/10"
          style={{ transform: 'translate3d(0, calc(var(--parallax-band, 0) * 35px), 0)' }}
        />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <span className="text-mask-wrap">
              <span className="text-mask-reveal font-headline font-bold text-xs tracking-widest uppercase text-[#FFCC00] block">
                PRODUKSI DAPUR PUSAT
              </span>
            </span>
            <h2 className="text-mask-wrap font-headline font-black text-3xl sm:text-4xl text-white leading-tight text-balance">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '80ms' } as React.CSSProperties}
              >
                Dipanggang Setiap Pagi, Dikirim Segar ke 5 Cabang.
              </span>
            </h2>
            <p className="font-body text-sm text-white/80 leading-relaxed">
              Setiap loyang bolu lembut ala Jepang dan krim keju kocok diracik setiap pagi di dapur
              pusat dan dikirim cepat melalui mitra driver online ke Kedaton, Pahoman, UIN Sukarame,
              Korpri, dan Navara.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-white/15">
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">100%</span>
                <span className="text-xs text-white/75">Bersertifikat Halal</span>
              </div>
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">07:00</span>
                <span className="text-xs text-white/75">Panggang Pagi</span>
              </div>
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">5</span>
                <span className="text-xs text-white/75">Cabang Aktif</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-white/10 bg-[#3B190D] p-4">
            <div
              className="parallax-layer grid grid-cols-2 sm:grid-cols-4 gap-3"
              style={{ transform: 'translate3d(calc(var(--parallax-band, 0) * -28px), 0, 0)' }}
            >
              {spotlightProducts.map((item, idx) => (
                <div
                  key={item.id}
                  className="card-interactive bg-white rounded-xl p-2 text-[#311309] shadow-md group"
                  style={{
                    transform: idx % 2 === 0
                      ? 'translate3d(0, calc(var(--parallax-band, 0) * -10px), 0)'
                      : 'translate3d(0, calc(var(--parallax-band, 0) * 10px), 0)',
                  }}
                >
                  <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#FFF8E1]">
                    <DessertImage
                      src={item.image}
                      alt={item.name}
                      accentColor={item.headerColor}
                      className="w-full h-full image-parallax-layer"
                      imgClassName="group-hover:scale-105 transition-transform duration-300"
                      style={{ transform: 'scale(1.1) translate3d(0, calc(var(--parallax-band, 0) * -12px), 0)' }}
                    />
                  </div>
                  <p className="font-headline font-extrabold text-xs mt-2 truncate">
                    {item.name}
                  </p>
                  <span className="font-mono-nums text-[11px] font-bold text-[#EA580C]">
                    Rp 25rb
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STOREFRONT FOOTER WITH HALAL INDONESIA LOGO */}
      <footer className="no-print bg-[#311309] text-white pt-10 pb-24 lg:pb-10 px-4 sm:px-6 border-t-2 border-[#EA580C]">
        <div className="max-w-7xl mx-auto flex flex-col gap-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 items-start">
            <div className="flex flex-col gap-2.5">
              <span className="font-headline font-black text-xl text-[#FFCC00] tracking-tight">
                CHEESEHOLIC
              </span>
              <p className="font-body text-xs text-white/80 leading-relaxed">
                Cheesecake box lembut ala Jepang &amp; Amerika di 5 cabang Bandar Lampung. Dipanggang
                segar tiap pagi, harga rata Rp 25.000.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                5 Cabang Aktif
              </h4>
              <ul className="font-body text-xs text-white/80 space-y-1.5">
                {outlets.map((o) => (
                  <li key={o.id}>
                    {o.name.replace('Outlet ', '')} — {o.hours}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2.5">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                Aksi Cepat
              </h4>
              <div className="flex flex-col items-start gap-2">
                <button
                  type="button"
                  onClick={onOpenCheckoutDrawer}
                  className="btn-press px-4 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-bold text-xs rounded-xl cursor-pointer"
                >
                  Buka Keranjang Pesanan
                </button>
                <button
                  type="button"
                  onClick={onGoToCabang}
                  className="text-xs text-white/80 hover:text-[#FFCC00] underline cursor-pointer"
                >
                  Cari Cabang Terdekat
                </button>
                {isStaffLoggedIn && (
                  <button
                    type="button"
                    onClick={onGoToAdmin}
                    className="text-xs text-white/80 hover:text-[#FFCC00] underline cursor-pointer"
                  >
                    Dasbor Admin Cabang
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                Sertifikasi Resmi
              </h4>
              <HalalIndonesiaLogo />
            </div>
          </div>

          <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/65">
            <p>© 2026 Cheeseholic Indonesia. Seluruh hak cipta dilindungi.</p>
            <p className="font-mono-nums">Reg. Halal Indonesia ID18110036353041225</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
