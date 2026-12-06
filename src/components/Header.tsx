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
  const [audioActive, setAudioActive] = useState(sounds.isEnabled());
  const isStaffLoggedIn = canViewAdminDashboard(currentUser);

  const toggleSound = () => {
    const next = !audioActive;
    sounds.setSoundEnabled(next);
    setAudioActive(next);
    if (next) sounds.playPop();
  };

  const handleNavClick = (tab: NavTab) => {
    sounds.playPop();
    setActiveTab(tab);
  };

  return (
    <header className="no-print fixed top-0 w-full z-40 pt-safe bg-[#FFCC00] border-b border-[#311309]/15 shadow-xs">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('menu')}
          className="flex items-center gap-2.5 text-left focus:outline-none group cursor-pointer shrink-0 whitespace-nowrap"
        >
          <div className="w-9 h-9 rounded-xl bg-[#311309] flex items-center justify-center text-[#FFCC00] shadow-xs group-hover:scale-105 transition-transform">
            <span className="material-symbols-outlined text-xl">cake</span>
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-headline font-extrabold text-lg sm:text-xl uppercase tracking-tight text-[#311309]">
              CHEESEHOLIC
            </span>
            <span className="font-headline text-[10px] tracking-widest uppercase text-[#311309]/75 font-bold">
              MULTI-BRANCH DESSERT
            </span>
          </div>
        </button>

        {/* Zone 2: Single-line Primary Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-1 bg-[#311309]/10 p-1 rounded-xl shrink-0"
        >
          <button
            type="button"
            onClick={() => handleNavClick('menu')}
            className={`px-3.5 py-1.5 rounded-lg font-headline font-bold text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'menu'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-white/60'
            }`}
          >
            Storefront
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('order')}
            className={`px-3.5 py-1.5 rounded-lg font-headline font-bold text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'order'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-white/60'
            }`}
          >
            Quick Order
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('cabang')}
            className={`px-3.5 py-1.5 rounded-lg font-headline font-bold text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'cabang'
                ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                : 'text-[#311309] hover:bg-white/60'
            }`}
          >
            5 Branches
          </button>

          {isStaffLoggedIn && (
            <button
              type="button"
              data-testid="nav-admin-dashboard"
              onClick={() => handleNavClick('staff-portal')}
              className={`px-3.5 py-1.5 rounded-lg font-headline font-bold text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'staff-portal'
                  ? 'bg-[#311309] text-[#FFCC00] shadow-xs'
                  : 'bg-white text-[#311309] hover:bg-[#FFF8E1]'
              }`}
            >
              <span className="material-symbols-outlined text-sm">dashboard</span>
              <span>Admin Dashboard</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Compact Utility + Orange Checkout Drawer CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={audioActive ? 'Mute alert audio' : 'Enable alert audio'}
            className="hidden sm:flex w-9 h-9 rounded-xl bg-white/80 hover:bg-white text-[#311309] items-center justify-center transition-colors cursor-pointer"
            aria-label={audioActive ? 'Mute sound' : 'Enable sound'}
          >
            <span className="material-symbols-outlined text-lg">
              {audioActive ? 'volume_up' : 'volume_off'}
            </span>
          </button>

          <button
            type="button"
            data-testid="header-staff-login-btn"
            onClick={() => {
              sounds.playPop();
              openLoginModal();
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white text-[#311309] font-headline font-bold text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">
              {currentUser ? 'verified_user' : 'person'}
            </span>
            <span>{currentUser ? currentUser.name.split(' ')[0] : 'Staff Login'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playPop();
              openCartModal();
            }}
            data-testid="open-checkout-drawer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-headline font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
            aria-label={`Open checkout drawer (${cartCount} items)`}
          >
            <span className="material-symbols-outlined text-lg">shopping_bag</span>
            <span>Checkout</span>
            <span className="font-mono-nums bg-[#311309] text-[#FFCC00] px-1.5 py-0.5 rounded-md text-xs font-extrabold leading-none">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
