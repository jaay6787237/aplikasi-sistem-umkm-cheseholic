import React from 'react';
import { NavTab } from './Header';
import { AuthUserSession } from './LoginScreen';
import { canViewAdminDashboard } from '../utils/authGuard';

interface BottomNavProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  cartCount: number;
  currentUser: AuthUserSession | null;
  newOrdersCount: number;
  openLoginModal: () => void;
}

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
      aria-label="Navigasi Seluler"
      className="no-print lg:hidden fixed bottom-0 w-full z-40 pb-safe bg-[#FFFDF5]/95 backdrop-blur-md border-t border-[#311309]/10 shadow-[0_-2px_12px_rgba(49,19,9,0.08)]"
    >
      <div
        className={`grid ${
          isStaffLoggedIn ? 'grid-cols-6' : 'grid-cols-5'
        } items-center h-16 px-1 text-center`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
            activeTab === 'menu'
              ? 'text-[#EA580C] font-bold'
              : 'text-[#5C4033] hover:text-[#311309]'
          }`}
        >
          <span className="material-symbols-outlined text-xl">bakery_dining</span>
          <span className="text-[10px] font-body truncate max-w-full">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('order')}
          className={`btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
            activeTab === 'order'
              ? 'text-[#EA580C] font-bold'
              : 'text-[#5C4033] hover:text-[#311309]'
          }`}
        >
          <span className="material-symbols-outlined text-xl">bolt</span>
          <span className="text-[10px] font-body truncate max-w-full">Pesan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cabang')}
          className={`btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
            activeTab === 'cabang'
              ? 'text-[#EA580C] font-bold'
              : 'text-[#5C4033] hover:text-[#311309]'
          }`}
        >
          <span className="material-symbols-outlined text-xl">storefront</span>
          <span className="text-[10px] font-body truncate max-w-full">Cabang</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cart')}
          className="btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[#EA580C] font-bold cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">shopping_bag</span>
          <span className="text-[10px] font-body font-mono-nums truncate max-w-full">
            Tas ({cartCount})
          </span>
        </button>

        {isStaffLoggedIn && (
          <button
            type="button"
            onClick={() => setActiveTab('staff-portal')}
            className={`btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
              activeTab === 'staff-portal'
                ? 'text-[#EA580C] font-extrabold'
                : 'text-[#5C4033] hover:text-[#311309]'
            }`}
          >
            <span className="material-symbols-outlined text-xl">dashboard</span>
            <span className="text-[10px] font-body truncate max-w-full">Admin</span>
          </button>
        )}

        <button
          type="button"
          onClick={openLoginModal}
          className="btn-press min-w-0 flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[#5C4033] hover:text-[#311309] cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">
            {isStaffLoggedIn ? 'verified_user' : 'person'}
          </span>
          <span className="text-[10px] font-body truncate max-w-full">
            {isStaffLoggedIn ? 'Akun' : 'Staf'}
          </span>
        </button>
      </div>
    </nav>
  );
};
