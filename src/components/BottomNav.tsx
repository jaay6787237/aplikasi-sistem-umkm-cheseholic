import React from 'react';
import { NavTab } from './Header';
import { AuthUserSession } from './LoginScreen';

interface BottomNavProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  cartCount: number;
  currentUser: AuthUserSession | null;
  newOrdersCount: number;
  openLoginModal: () => void;
}

import { canViewAdminDashboard } from '../utils/authGuard';

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  cartCount,
  currentUser,
  openLoginModal,
}) => {
  const isStaffLoggedIn = canViewAdminDashboard(currentUser);

  return (
    <nav
      aria-label="Mobile Navigation"
      className="no-print lg:hidden fixed bottom-0 w-full z-40 pb-safe bg-white/95 backdrop-blur-md border-t border-[#311309]/10 shadow-[0_-2px_12px_rgba(49,19,9,0.08)]"
    >
      <div
        className={`grid ${
          isStaffLoggedIn ? 'grid-cols-5' : 'grid-cols-4'
        } items-center h-16 px-1 text-center`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'menu'
              ? 'text-[#EA580C] font-bold'
              : 'text-[#5C4033] hover:text-[#311309]'
          }`}
        >
          <span className="material-symbols-outlined text-xl">bakery_dining</span>
          <span className="text-[10px] font-body">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cabang')}
          className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'cabang'
              ? 'text-[#EA580C] font-bold'
              : 'text-[#5C4033] hover:text-[#311309]'
          }`}
        >
          <span className="material-symbols-outlined text-xl">storefront</span>
          <span className="text-[10px] font-body">Branches</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cart')}
          className="flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[#EA580C] font-bold transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">shopping_bag</span>
          <span className="text-[10px] font-body font-mono-nums">Bag ({cartCount})</span>
        </button>

        {isStaffLoggedIn && (
          <button
            type="button"
            onClick={() => setActiveTab('staff-portal')}
            className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'staff-portal'
                ? 'text-[#EA580C] font-extrabold'
                : 'text-[#5C4033] hover:text-[#311309]'
            }`}
          >
            <span className="material-symbols-outlined text-xl">dashboard</span>
            <span className="text-[10px] font-body">Admin</span>
          </button>
        )}

        <button
          type="button"
          onClick={openLoginModal}
          className="flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[#5C4033] hover:text-[#311309] transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">
            {isStaffLoggedIn ? 'verified_user' : 'person'}
          </span>
          <span className="text-[10px] font-body">
            {isStaffLoggedIn ? 'Account' : 'Staff'}
          </span>
        </button>
      </div>
    </nav>
  );
};
