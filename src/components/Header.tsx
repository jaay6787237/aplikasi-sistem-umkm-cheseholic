import React, { useState } from 'react';
import { AuthUserSession } from './LoginScreen';
import { sounds } from '../utils/soundEffects';
import { canViewAdminDashboard } from '../utils/authGuard';

export type NavTab =
  | 'menu'
  | 'cabang'
  | 'order'
  | 'cart'
  | 'staff-portal';

interface HeaderProps {
  cartCount: number;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  openCartModal: () => void;
  openLoginModal: () => void;
  openSyncModal: () => void;
  currentUser: AuthUserSession | null;
  newOrdersCount: number;
  syncStatus: 'connected' | 'syncing' | 'offline' | 'error';
}

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  activeTab,
  setActiveTab,
  openCartModal,
  openLoginModal,
  currentUser,
}) => {
  const [isMuted, setIsMuted] = useState<boolean>(!sounds.isEnabled());
  const isStaffLoggedIn = canViewAdminDashboard(currentUser);

  const toggleMute = () => {
    const nextMuted = !isMuted;
    sounds.setSoundEnabled(!nextMuted);
    setIsMuted(nextMuted);
    if (!nextMuted) sounds.playPop();
  };

  const handleNavClick = (tab: NavTab) => {
    sounds.playPop();
    setActiveTab(tab);
  };

  return (
    <header className="no-print fixed top-0 w-full z-40 pt-safe bg-[#FFCC00]/95 backdrop-blur-md border-b border-[#311309]/10 shadow-xs">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('menu')}
          className="flex items-center gap-2.5 text-left group focus:outline-none cursor-pointer shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-[#311309] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <span className="material-symbols-outlined text-[#FFCC00] text-xl">
              cake
            </span>
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-headline font-black text-lg sm:text-xl tracking-tight text-[#311309] uppercase">
              CHEESEHOLIC
            </span>
            <span className="text-[10px] font-bold tracking-widest uppercase text-[#311309]/80">
              DESSERT MULTI-CABANG
            </span>
          </div>
        </button>

        {/* Zone 2: Center Navigation Capsule */}
        <nav
          aria-label="Navigasi Utama"
          className="hidden lg:flex items-center gap-1 bg-[#311309]/10 p-1 rounded-2xl shrink-0"
        >
          <button
            type="button"
            onClick={() => handleNavClick('menu')}
            className={`btn-press px-4 py-1.5 rounded-xl font-headline font-bold text-xs whitespace-nowrap cursor-pointer ${
              activeTab === 'menu'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-[#311309]/10'
            }`}
          >
            Etalase Menu
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('order')}
            className={`btn-press px-4 py-1.5 rounded-xl font-headline font-bold text-xs whitespace-nowrap cursor-pointer ${
              activeTab === 'order'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-[#311309]/10'
            }`}
          >
            Pesan Cepat
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('cabang')}
            className={`btn-press px-4 py-1.5 rounded-xl font-headline font-bold text-xs whitespace-nowrap cursor-pointer ${
              activeTab === 'cabang'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-[#311309]/10'
            }`}
          >
            5 Cabang
          </button>

          {isStaffLoggedIn && (
            <button
              type="button"
              data-testid="nav-admin-dashboard"
              onClick={() => handleNavClick('staff-portal')}
              className={`btn-press px-4 py-1.5 rounded-xl font-headline font-bold text-xs whitespace-nowrap cursor-pointer ${
                activeTab === 'staff-portal'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-[#311309] hover:bg-[#311309]/10'
              }`}
            >
              Dasbor Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Sound toggle + Staff Login + Checkout CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
            title={isMuted ? 'Suara dimatikan' : 'Suara aktif'}
            className="hidden sm:flex w-9 h-9 rounded-xl bg-white/80 hover:bg-white text-[#311309] items-center justify-center border border-[#311309]/15 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">
              {isMuted ? 'volume_off' : 'volume_up'}
            </span>
          </button>

          <button
            type="button"
            data-testid="header-staff-login-btn"
            onClick={() => {
              sounds.playPop();
              openLoginModal();
            }}
            className="btn-press hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FFFDF5] text-[#311309] font-headline font-bold text-xs border border-[#311309]/15 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-base">
              {currentUser ? 'verified_user' : 'person'}
            </span>
            <span>{currentUser ? currentUser.name.split(' ')[0] : 'Login Staf'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playPop();
              openCartModal();
            }}
            data-testid="open-checkout-drawer"
            className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            aria-label={`Buka keranjang pesanan (${cartCount} item)`}
          >
            <span className="material-symbols-outlined text-base">shopping_bag</span>
            <span>Keranjang</span>
            <span className="px-1.5 py-0.5 rounded-full bg-[#311309] text-[#FFCC00] font-mono-nums text-[11px] font-black leading-none">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
