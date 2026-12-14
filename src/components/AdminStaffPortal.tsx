import { useState, useEffect } from 'react';
import { Product, Outlet } from '../utils/orderCalculator';
import { VariantStock, StockDispatchLog, DispatchStatus } from '../utils/inventoryManager';
import { DirectOrder, OrderStatus, StockLogEntry } from '../utils/orderManager';
import { BRANCH_OPTIONS, normalizeBranchId } from '../utils/branchFilter';
import { AppNavTab, mapPostLoginTab } from '../utils/authGuard';
import { AuthUserSession, LoginScreen } from './LoginScreen';
import { KitchenProduction } from './KitchenProduction';
import { AdminDashboard } from './AdminDashboard';
import { CentralMonitoringView } from './CentralMonitoringView';
import { MonthlyReportView } from './MonthlyReportView';

interface AdminStaffPortalProps {
  products: Product[];
  outlets: Outlet[];
  currentSession: AuthUserSession | null;
  onLoginSuccess: (session: AuthUserSession) => void;
  onLogout: () => void;
  openLoginModal: () => void;
  orders: DirectOrder[];
  onUpdateOrderStatus: (
    orderId: string,
    newStatus: OrderStatus,
    customToast?: { title: string; message: string }
  ) => void;
  onOrderVerified?: (payload: {
    order: DirectOrder;
    inventory?: Record<string, Record<string, VariantStock>>;
    stockLogs?: StockLogEntry[];
  }) => void;
  inventoryState: Record<string, Record<string, VariantStock>>;
  onUpdateStock: (outletId: string, productId: string, newStock: number) => void;
  onRestockInventory?: (
    outletId: string,
    productId: string,
    quantity: number,
    note?: string
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
  dispatchLogs: StockDispatchLog[];
  stockLogs?: StockLogEntry[];
  onAddDispatchLog: (newLog: StockDispatchLog) => void;
  onUpdateCourierStatus: (
    logId: string,
    newStatus: DispatchStatus
  ) => void;
  onNavigateToTab: (tab: AppNavTab) => void;
  syncStatus?: 'connected' | 'syncing' | 'offline' | 'error';
  openSyncModal?: () => void;
}

export type DashboardView =
  | 'branch-overview'
  | 'central-monitoring'
  | 'monthly-report'
  | 'kitchen'
  | 'accounts';

export function AdminStaffPortal({
  products,
  outlets,
  currentSession,
  onLoginSuccess,
  onLogout,
  openLoginModal,
  orders,
  onUpdateOrderStatus,
  onOrderVerified,
  inventoryState,
  onUpdateStock,
  onRestockInventory,
  dispatchLogs,
  stockLogs = [],
  onAddDispatchLog,
  onUpdateCourierStatus,
  onNavigateToTab,
  syncStatus = 'connected',
  openSyncModal,
}: AdminStaffPortalProps) {
  const isOutletStaff = currentSession?.role === 'outlet';
  const isKitchenStaff = currentSession?.role === 'kitchen';
  const isAdminPusat = currentSession?.role === 'admin';

  const [activeBranchId, setActiveBranchId] = useState<string>(
    normalizeBranchId(currentSession?.outletId || 'kedaton')
  );
  const [activeView, setActiveView] = useState<DashboardView>('branch-overview');

  useEffect(() => {
    if (currentSession?.outletId) {
      setActiveBranchId(normalizeBranchId(currentSession.outletId));
    }
    if (currentSession?.role === 'kitchen') {
      setActiveView('kitchen');
    } else if (currentSession?.role === 'admin') {
      setActiveView('central-monitoring'); // Default for admin pusat: Central Monitoring
    } else {
      setActiveView('branch-overview');
    }
  }, [currentSession]);

  const availableBranches = isOutletStaff
    ? BRANCH_OPTIONS.filter((b) => b.id === normalizeBranchId(currentSession?.outletId || 'kedaton'))
    : BRANCH_OPTIONS;

  if (!currentSession) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBEB] py-10 px-4">
        <LoginScreen
          outlets={outlets}
          currentSession={null}
          onLoginSuccess={onLoginSuccess}
          onLogout={onLogout}
          onNavigateToTab={(tab) => onNavigateToTab(mapPostLoginTab(tab))}
        />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBEB] pb-24 lg:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT SIDEBAR — STRICTLY NO RED NOTIFICATION DOTS */}
        <aside
          data-testid="admin-sidebar"
          aria-label="Bilah Sisi Cabang"
          className="no-print w-full lg:w-64 shrink-0 bg-white rounded-2xl border border-[#311309]/10 shadow-xs p-4 space-y-6 lg:sticky lg:top-22"
        >
          {/* Active Role Header */}
          <div className="pb-4 border-b border-[#311309]/10">
            <span className="font-headline font-bold text-[10px] uppercase tracking-widest text-[#EA580C]">
              {isAdminPusat ? 'Admin Pusat & Manajemen' : 'Admin Cheeseholic'}
            </span>
            <h2 className="font-headline font-black text-base text-[#311309] mt-0.5 truncate">
              {currentSession ? currentSession.name : 'Operasional Cabang'}
            </h2>
            {currentSession && (
              <p className="font-mono-nums text-xs text-[#5C4033] mt-0.5">
                @{currentSession.username}
              </p>
            )}
          </div>

          {/* Branch Switcher (Shown for admin or non-outlet) */}
          {!isOutletStaff && (
            <div className="space-y-2">
              <span className="block font-headline font-extrabold text-[11px] uppercase tracking-wider text-[#5C4033] px-2">
                Pilih Cabang
              </span>
              <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
                {availableBranches.map((branch) => {
                  const isActive =
                    activeBranchId === branch.id &&
                    (isKitchenStaff ? activeView === 'kitchen' : activeView === 'branch-overview');
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      data-testid={`sidebar-branch-${branch.id}`}
                      onClick={() => {
                        setActiveBranchId(branch.id);
                        if (!isKitchenStaff) {
                          setActiveView('branch-overview');
                        }
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl font-headline font-bold text-xs flex items-center justify-between transition-colors cursor-pointer text-left ${
                        isActive
                          ? 'bg-[#FFCC00] text-[#311309] shadow-xs'
                          : 'text-[#311309] hover:bg-[#FFF8E1]'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-base shrink-0">
                          storefront
                        </span>
                        <span className="truncate">{branch.shortName}</span>
                      </span>
                      <span className="font-mono-nums text-[10px] text-[#5C4033] font-semibold">
                        #{BRANCH_OPTIONS.findIndex((b) => b.id === branch.id) + 1}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          )}

          {/* Operations Views (Hidden when outlet staff locked to single outlet) */}
          {!isOutletStaff && (
            <div className="space-y-1.5 pt-2 border-t border-[#311309]/10">
              <span className="block font-headline font-extrabold text-[11px] uppercase tracking-wider text-[#5C4033] px-2">
                Operasional
              </span>

              {/* ADMIN PUSAT EXCLUSIVE: MONITORING TERPUSAT & LAPORAN BULANAN */}
              {isAdminPusat && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveView('central-monitoring')}
                    className={`w-full px-3 py-2 rounded-xl font-headline font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                      activeView === 'central-monitoring'
                        ? 'bg-[#311309] text-[#FFCC00]'
                        : 'text-[#311309] hover:bg-[#FFF8E1]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">visibility</span>
                    <span>Monitoring Terpusat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveView('monthly-report')}
                    className={`w-full px-3 py-2 rounded-xl font-headline font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                      activeView === 'monthly-report'
                        ? 'bg-[#311309] text-[#FFCC00]'
                        : 'text-[#311309] hover:bg-[#FFF8E1]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">description</span>
                    <span>Laporan Bulanan Pusat</span>
                  </button>
                </>
              )}

              {!isKitchenStaff && (
                <button
                  type="button"
                  onClick={() => setActiveView('branch-overview')}
                  className={`w-full px-3 py-2 rounded-xl font-headline font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                    activeView === 'branch-overview'
                      ? 'bg-[#311309] text-[#FFCC00]'
                      : 'text-[#311309] hover:bg-[#FFF8E1]'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">analytics</span>
                  <span>Konsol Cabang</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveView('kitchen')}
                className={`w-full px-3 py-2 rounded-xl font-headline font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                  activeView === 'kitchen'
                    ? 'bg-[#311309] text-[#FFCC00]'
                    : 'text-[#311309] hover:bg-[#FFF8E1]'
                }`}
              >
                <span className="material-symbols-outlined text-base">soup_kitchen</span>
                <span>Dapur &amp; Pengiriman</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('accounts')}
                className={`w-full px-3 py-2 rounded-xl font-headline font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                  activeView === 'accounts'
                    ? 'bg-[#311309] text-[#FFCC00]'
                    : 'text-[#311309] hover:bg-[#FFF8E1]'
                }`}
              >
                <span className="material-symbols-outlined text-base">manage_accounts</span>
                <span>Akun Staf</span>
              </button>
            </div>
          )}

          {/* Sidebar Account Switcher & Sync Status */}
          <div className="pt-3 border-t border-[#311309]/10 flex flex-col gap-2">
            {openSyncModal && (
              <button
                type="button"
                data-testid="sidebar-sync-status-btn"
                onClick={openSyncModal}
                className={`w-full py-2 px-3 rounded-xl font-headline font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                  syncStatus === 'connected'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : syncStatus === 'syncing'
                    ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <span className="material-symbols-outlined text-sm">
                  {syncStatus === 'connected' ? 'cloud_done' : syncStatus === 'syncing' ? 'sync' : 'cloud_off'}
                </span>
                <span>
                  {syncStatus === 'connected'
                    ? 'Sinkronisasi: Terhubung'
                    : syncStatus === 'syncing'
                    ? 'Menyinkronkan...'
                    : 'Cache Luring'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={openLoginModal}
              className="w-full py-2 px-3 rounded-xl bg-[#FFF8E1] hover:bg-[#FFCC00]/50 text-[#311309] font-headline font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-sm">swap_horiz</span>
              <span>Ganti Akun</span>
            </button>
          </div>
        </aside>

        {/* MAIN BRANCH-SPECIFIC WORKSPACE */}
        <div
          key={`${activeView}-${activeBranchId}`}
          className="flex-1 min-w-0 w-full page-transition-enter"
        >
          {activeView === 'central-monitoring' && isAdminPusat && (
            <CentralMonitoringView
              products={products}
              outlets={outlets}
              inventoryState={inventoryState}
              dispatchLogs={dispatchLogs}
              orders={orders}
              stockLogs={stockLogs}
              onRestockInventory={onRestockInventory}
            />
          )}

          {activeView === 'monthly-report' && isAdminPusat && (
            <MonthlyReportView
              products={products}
              outlets={outlets}
              orders={orders}
            />
          )}

          {activeView === 'branch-overview' && (
            <AdminDashboard
              products={products}
              outlets={outlets}
              activeBranchId={activeBranchId}
              orders={orders}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onOrderVerified={onOrderVerified}
              inventoryState={inventoryState}
              onUpdateStock={onUpdateStock}
              dispatchLogs={dispatchLogs}
              stockLogs={stockLogs}
              onConfirmStockReceived={onUpdateCourierStatus}
              readOnlyMonitoring={isAdminPusat}
            />
          )}

          {activeView === 'kitchen' && !isOutletStaff && (
            <KitchenProduction
              products={products}
              outlets={outlets}
              activeBranchId={activeBranchId}
              orders={orders}
              onUpdateOrderStatus={onUpdateOrderStatus}
              inventoryState={inventoryState}
              dispatchLogs={dispatchLogs}
              onAddDispatchLog={onAddDispatchLog}
              onGoToDashboard={isKitchenStaff ? undefined : () => setActiveView('branch-overview')}
              readOnlyMonitoring={isAdminPusat}
            />
          )}

          {activeView === 'accounts' && (
            <LoginScreen
              outlets={outlets}
              currentSession={currentSession}
              onLoginSuccess={(session) => {
                onLoginSuccess(session);
                if (session.outletId) {
                  setActiveBranchId(normalizeBranchId(session.outletId));
                }
                setActiveView(session.role === 'admin' ? 'central-monitoring' : 'branch-overview');
              }}
              onLogout={onLogout}
              onNavigateToTab={(tab) => {
                if (tab === 'kitchen') setActiveView('kitchen');
                else if (tab === 'admin' || tab === 'outlet-terminal') setActiveView('branch-overview');
                else onNavigateToTab('menu');
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
