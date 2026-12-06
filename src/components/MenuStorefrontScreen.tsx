import React, { useState } from 'react';
import { Product, Outlet } from '../utils/orderCalculator';
import { DessertImage } from './DessertImage';
import { HalalIndonesiaLogo } from './HalalIndonesiaLogo';
import { useParallax } from '../hooks/useParallax';

interface MenuStorefrontScreenProps {
  products: Product[];
  outlets: Outlet[];
  cart: Record<string, number>;
  updateQty: (productId: string, delta: number) => void;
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
  onOpenCheckoutDrawer,
  onGoToCabang,
  onGoToAdmin,
  isStaffLoggedIn = false,
  isLoading = false,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const {
    rootRef,
    bandRef,
    tiltCardRef,
    handleCardPointerMove,
    handleCardPointerLeave,
  } = useParallax();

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

  const spotlightProducts = products.slice(0, 4);

  return (
    <div ref={rootRef} className="flex flex-col w-full bg-[#FFCC00] min-h-screen overflow-x-clip">
      {/* MULTI-LAYERED PARALLAX HERO SECTION ON BRIGHT YELLOW #FFCC00 */}
      <section
        data-testid="parallax-hero-stage"
        className="relative w-full px-4 sm:px-6 pt-8 pb-12 border-b border-[#311309]/10 overflow-hidden"
      >
        {/* Ambient Depth Parallax Shapes (GPU Composited) */}
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#FFE169]/60"
          style={{ transform: 'translate3d(0, var(--parallax-fast, 0px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -bottom-28 -left-16 w-72 h-72 rounded-full bg-[#F59E0B]/20"
          style={{ transform: 'translate3d(0, var(--parallax-med, 0px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none hidden lg:block absolute top-16 left-[46%] w-24 h-24 rounded-3xl rotate-12 border-2 border-[#311309]/10 bg-white/25"
          style={{ transform: 'translate3d(0, calc(var(--parallax-med, 0px) * 0.7), 0) rotate(12deg)' }}
        />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div
            className="parallax-layer lg:col-span-7 flex flex-col items-start gap-5"
            style={{ transform: 'translate3d(0, calc(var(--parallax-slow, 0px) * -0.45), 0)' }}
          >
            <span className="text-mask-wrap">
              <span
                className="text-mask-reveal font-headline font-extrabold text-xs uppercase tracking-[0.18em] text-[#311309]/80"
                style={{ '--mask-delay': '0ms' } as React.CSSProperties}
              >
                Bandar Lampung Signature Box Bar • 5 Branches Open Daily
              </span>
            </span>

            <h1 className="text-mask-wrap font-headline font-black text-4xl sm:text-5xl lg:text-[3.5rem] text-[#311309] leading-[1.06] tracking-tight text-balance max-w-2xl">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '70ms' } as React.CSSProperties}
              >
                Melt-in-Mouth Cheesecake Boxes, Fresh Every Morning.
              </span>
            </h1>

            <p className="text-mask-wrap font-body text-base sm:text-lg text-[#311309]/85 max-w-xl leading-relaxed">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '140ms' } as React.CSSProperties}
              >
                Japanese sponge layered with whipped cream cheese and generous gourmet toppings. Flat <strong className="font-headline font-extrabold">IDR 25K</strong> across all 12 handcrafted flavors.
              </span>
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToGrid}
                className="btn-press inline-flex items-center gap-2 px-6 py-3.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-extrabold text-sm shadow-md cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Browse Dessert Menu</span>
                <span className="material-symbols-outlined text-lg">arrow_downward</span>
              </button>

              <button
                type="button"
                onClick={onOpenCheckoutDrawer}
                className="btn-press inline-flex items-center gap-2 px-5 py-3.5 bg-white hover:bg-[#FFFDF5] text-[#311309] rounded-xl font-headline font-bold text-sm border border-[#311309]/15 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-lg text-[#EA580C]">shopping_bag</span>
                <span>Open Checkout Drawer</span>
              </button>
            </div>

            {/* Clean Typographic Value Bar */}
            <div className="grid grid-cols-3 gap-6 pt-5 border-t border-[#311309]/15 w-full max-w-lg">
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  IDR 25K
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  Flat price / box
                </span>
              </div>
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  12
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  Signature flavors
                </span>
              </div>
              <div>
                <span className="font-headline font-black text-2xl text-[#311309] tabular-nums block">
                  5
                </span>
                <span className="font-body text-xs text-[#311309]/75 font-medium">
                  City branches
                </span>
              </div>
            </div>
          </div>

          {/* 3D Tilt & Depth Parallax Feature Visual Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-sm">
              {/* Counter-moving depth accent card tucked cleanly below bottom-left edge */}
              <div
                aria-hidden="true"
                className="parallax-layer hidden sm:flex absolute -left-6 -bottom-4 z-20 bg-[#311309] text-[#FFCC00] px-3.5 py-2.5 rounded-2xl shadow-lg items-center gap-2 border border-white/10 pointer-events-none"
                style={{ transform: 'translate3d(0, calc(var(--parallax-med, 0px) * 0.25), 0)' }}
              >
                <span className="material-symbols-outlined text-base">bakery_dining</span>
                <span className="font-headline font-bold text-xs whitespace-nowrap">
                  Whipped Cream Cheese Daily
                </span>
              </div>

              {/* Secondary floating parallax dish preview */}
              <div
                aria-hidden="true"
                className="parallax-layer hidden sm:block absolute -right-4 -top-4 z-20 w-20 h-20 rounded-2xl overflow-hidden bg-white p-1 shadow-lg border border-[#311309]/10 pointer-events-none"
                style={{ transform: 'translate3d(0, calc(var(--parallax-fast, 0px) * -0.35), 0) rotate(6deg)' }}
              >
                <DessertImage
                  src={products[2]?.image || ''}
                  alt="Choco Cheese preview"
                  accentColor="#B87A1E"
                  className="w-full h-full rounded-xl image-parallax-layer"
                  style={{ transform: 'scale(1.12) translate3d(0, calc(var(--parallax-med, 0px) * -0.14), 0)' }}
                />
              </div>

              <div
                ref={tiltCardRef}
                onMouseMove={handleCardPointerMove}
                onMouseLeave={handleCardPointerLeave}
                className="parallax-card-3d relative w-full bg-white rounded-3xl p-4 shadow-xl border border-[#311309]/10 group"
              >
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#FFF8E1]">
                  <DessertImage
                    src={products[0]?.image || ''}
                    alt="Cheeseholic Lotus Biscoff Signature Box"
                    accentColor="#D01923"
                    loading="eager"
                    className="w-full h-full image-parallax-layer"
                    imgClassName="transition-transform duration-300 group-hover:scale-105"
                    style={{ transform: 'scale(1.1) translate3d(0, calc(var(--parallax-slow, 0px) * -0.22), 0)' }}
                  />
                </div>
                <div className="pt-3.5 pb-2 px-1 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-headline font-bold uppercase tracking-wider text-[#EA580C] block">
                      Best Seller #1
                    </span>
                    <h2 className="font-headline font-extrabold text-lg text-[#311309]">
                      Lotus Biscoff Box
                    </h2>
                  </div>
                  <span className="font-headline font-black text-lg text-[#311309] bg-[#FFCC00] px-3 py-1 rounded-lg tabular-nums shrink-0">
                    IDR 25K
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* E-COMMERCE DESSERT CATALOG GRID */}
      <section id="dessert-catalog" className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-10 flex-1">
        <div className="flex flex-col gap-6">
          {/* Header & Search */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-mask-wrap">
                <span className="text-mask-reveal font-headline font-extrabold text-xs uppercase tracking-widest text-[#311309]/75">
                  Cheeseholic Storefront
                </span>
              </span>
              <h2 className="text-mask-wrap font-headline font-black text-2xl sm:text-3xl text-[#311309] tracking-tight mt-0.5">
                <span
                  className="text-mask-reveal"
                  style={{ '--mask-delay': '60ms' } as React.CSSProperties}
                >
                  All Dessert Variants — IDR 25K Each
                </span>
              </h2>
            </div>

            <div className="relative w-full md:w-72">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5C4033] text-lg">
                search
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search flavor..."
                className="w-full bg-white text-[#311309] placeholder:text-[#5C4033]/60 text-sm pl-10 pr-4 py-2.5 rounded-xl border border-[#311309]/15 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: 'all', label: 'All Flavors (12)' },
              { id: 'best', label: 'Best Sellers' },
              { id: 'choco', label: 'Chocolate' },
              { id: 'cheese', label: 'Cheese & Fruit' },
              { id: 'coffee', label: 'Coffee & Matcha' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`btn-press px-4 py-2 rounded-xl font-headline text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#311309] text-[#FFCC00] shadow-sm'
                    : 'bg-white/90 text-[#311309] hover:bg-white border border-[#311309]/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Product Grid */}
          {isLoading ? (
            <div
              data-testid="catalog-skeleton-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
              aria-busy="true"
              aria-label="Loading dessert variants"
            >
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl overflow-hidden shadow-sm border border-[#311309]/10 flex flex-col"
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
            <div className="bg-white rounded-2xl p-10 text-center border border-[#311309]/10 page-transition-enter">
              <p className="font-headline font-bold text-base text-[#311309]">
                No desserts matched &quot;{searchTerm}&quot;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedCategory('all');
                }}
                className="btn-press mt-3 px-4 py-2 bg-[#EA580C] text-white rounded-xl font-headline font-bold text-xs cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div
              key={selectedCategory}
              className="page-transition-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
            >
              {filteredProducts.map((product, idx) => {
                const currentQty = cart[product.id] || 0;
                const parallaxRate = idx % 2 === 0 ? -0.14 : -0.22;
                return (
                  <article
                    key={product.id}
                    className="card-interactive flex flex-col bg-white rounded-2xl overflow-hidden shadow-sm border border-[#311309]/10 group"
                  >
                    {/* Product Image with Scroll Depth Parallax & Shimmer Loading */}
                    <div className="relative aspect-[4/3] bg-[#FFF8E1] overflow-hidden">
                      <DessertImage
                        src={product.image}
                        alt={product.name}
                        accentColor={product.headerColor}
                        className="w-full h-full image-parallax-layer"
                        imgClassName="group-hover:scale-105 transition-transform duration-300"
                        style={{
                          transform: `scale(1.09) translate3d(0, calc(var(--parallax-slow, 0px) * ${parallaxRate}), 0)`,
                        }}
                      />
                      <span className="absolute top-3 left-3 bg-[#311309] text-[#FFCC00] font-headline font-extrabold text-xs px-2.5 py-1 rounded-lg tabular-nums shadow-xs">
                        IDR 25K
                      </span>
                    </div>

                    {/* Card Details */}
                    <div className="p-4 flex flex-col justify-between flex-grow gap-4">
                      <div>
                        <h3 className="font-headline font-extrabold text-lg text-[#311309] leading-snug">
                          {product.name}
                        </h3>
                        <p className="font-body text-xs text-[#5C4033] mt-1 line-clamp-2 leading-relaxed">
                          {product.subtitle}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#311309]/10 gap-2">
                        <span className="font-headline font-black text-sm text-[#311309] tabular-nums">
                          Rp 25.000
                        </span>

                        {currentQty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateQty(product.id, 1)}
                            className="btn-press inline-flex items-center gap-1 px-3.5 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl font-headline font-bold text-xs shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-sm">add</span>
                            <span>Add to Bag</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 bg-[#FFF8E1] px-2 py-1 rounded-xl border border-[#311309]/15">
                            <button
                              type="button"
                              onClick={() => updateQty(product.id, -1)}
                              className="btn-press w-6 h-6 rounded-lg bg-white text-[#311309] flex items-center justify-center text-sm font-bold shadow-xs cursor-pointer"
                              aria-label={`Decrease ${product.name}`}
                            >
                              -
                            </button>
                            <span className="font-mono-nums font-bold text-xs w-4 text-center text-[#311309]">
                              {currentQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(product.id, 1)}
                              className="btn-press w-6 h-6 rounded-lg bg-[#EA580C] text-white flex items-center justify-center text-sm font-bold shadow-xs cursor-pointer"
                              aria-label={`Increase ${product.name}`}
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
        className="relative w-full bg-[#311309] text-white py-14 px-4 sm:px-6 overflow-hidden border-t border-white/10"
      >
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -top-16 right-8 w-80 h-80 rounded-full bg-[#EA580C]/20"
          style={{ transform: 'translate3d(0, calc(var(--parallax-band, 0) * -42px), 0)' }}
        />
        <div
          aria-hidden="true"
          className="parallax-layer pointer-events-none absolute -bottom-20 left-8 w-72 h-72 rounded-full bg-[#FFCC00]/10"
          style={{ transform: 'translate3d(0, calc(var(--parallax-band, 0) * 38px), 0)' }}
        />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <span className="text-mask-wrap">
              <span className="text-mask-reveal font-headline font-bold text-xs uppercase tracking-[0.16em] text-[#FFCC00] block">
                Central Kitchen Craftsmanship
              </span>
            </span>
            <h2 className="text-mask-wrap font-headline font-black text-3xl sm:text-4xl text-white leading-tight text-balance">
              <span
                className="text-mask-reveal"
                style={{ '--mask-delay': '80ms' } as React.CSSProperties}
              >
                Baked Every Morning, Dispatched Fresh to 5 Outlets.
              </span>
            </h2>
            <p className="font-body text-sm text-white/80 leading-relaxed">
              Every batch of soft Japanese sponge and rich cream cheese frosting leaves our central kitchen daily via instant online courier partners, arriving chilled at Kedaton, Pahoman, UIN Sukarame, Korpri, and Navara.
            </p>
            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-white/15">
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">100%</span>
                <span className="text-xs text-white/75">Halal Certified</span>
              </div>
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">07:00</span>
                <span className="text-xs text-white/75">Morning Bake</span>
              </div>
              <div>
                <span className="font-headline font-black text-xl text-[#FFCC00] block tabular-nums">5</span>
                <span className="text-xs text-white/75">Active Outlets</span>
              </div>
            </div>
          </div>

          {/* Scroll-Synchronized Gliding Dessert Strip */}
          <div className="lg:col-span-7 overflow-hidden rounded-3xl bg-white/5 border border-white/10 p-4">
            <div
              className="parallax-layer grid grid-cols-2 sm:grid-cols-4 gap-3"
              style={{ transform: 'translate3d(calc(var(--parallax-band, 0) * -28px), 0, 0)' }}
            >
              {spotlightProducts.map((item, idx) => (
                <div
                  key={item.id}
                  className="card-interactive bg-white rounded-2xl p-2.5 text-[#311309] shadow-lg group"
                  style={{
                    transform: idx % 2 === 0
                      ? 'translate3d(0, calc(var(--parallax-band, 0) * -10px), 0)'
                      : 'translate3d(0, calc(var(--parallax-band, 0) * 10px), 0)',
                  }}
                >
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FFF8E1]">
                    <DessertImage
                      src={item.image}
                      alt={item.name}
                      accentColor={item.headerColor}
                      className="w-full h-full image-parallax-layer"
                      imgClassName="group-hover:scale-105 transition-transform duration-300"
                      style={{ transform: 'scale(1.1) translate3d(0, calc(var(--parallax-band, 0) * -12px), 0)' }}
                    />
                  </div>
                  <p className="font-headline font-bold text-xs mt-2 truncate">
                    {item.name}
                  </p>
                  <span className="font-mono-nums text-[11px] font-semibold text-[#EA580C]">
                    IDR 25K
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STOREFRONT FOOTER WITH HALAL INDONESIA LOGO */}
      <footer className="no-print bg-[#311309] text-white pt-10 pb-24 lg:pb-10 px-4 sm:px-6 border-t-4 border-[#EA580C]">
        <div className="max-w-7xl mx-auto flex flex-col gap-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 items-start">
            {/* Brand Summary */}
            <div className="flex flex-col gap-2.5">
              <span className="font-headline font-black text-2xl text-[#FFCC00] tracking-tight">
                CHEESEHOLIC
              </span>
              <p className="font-body text-xs text-white/80 leading-relaxed">
                Handcrafted Japanese &amp; American Cheesecake Box Bar across 5 Bandar Lampung branches. Freshly baked every morning at IDR 25K flat.
              </p>
            </div>

            {/* Branches */}
            <div className="flex flex-col gap-2">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                5 Active Branches
              </h4>
              <ul className="font-body text-xs text-white/80 space-y-1.5">
                {outlets.map((o) => (
                  <li key={o.id}>
                    {o.name.replace('Outlet ', '')} — {o.hours}
                  </li>
                ))}
              </ul>
            </div>

            {/* Quick Links */}
            <div className="flex flex-col gap-2.5">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                Quick Actions
              </h4>
              <div className="flex flex-col items-start gap-2">
                <button
                  type="button"
                  onClick={onOpenCheckoutDrawer}
                  className="btn-press px-4 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-bold text-xs rounded-xl cursor-pointer"
                >
                  Open Checkout Drawer
                </button>
                <button
                  type="button"
                  onClick={onGoToCabang}
                  className="text-xs text-white/80 hover:text-[#FFCC00] underline cursor-pointer"
                >
                  Find Nearest Branch
                </button>
                {isStaffLoggedIn && (
                  <button
                    type="button"
                    onClick={onGoToAdmin}
                    className="text-xs text-white/80 hover:text-[#FFCC00] underline cursor-pointer"
                  >
                    Admin Branch Dashboard
                  </button>
                )}
              </div>
            </div>

            {/* Halal Indonesia Certification Logo */}
            <div className="flex flex-col gap-2">
              <h4 className="font-headline font-bold text-sm text-[#FFCC00]">
                Official Certification
              </h4>
              <HalalIndonesiaLogo />
            </div>
          </div>

          <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/65">
            <p>© 2026 Cheeseholic Indonesia. All rights reserved.</p>
            <p className="font-mono-nums">Halal Indonesia Reg. ID18110036353041225</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
