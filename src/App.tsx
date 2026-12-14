/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Header, NavTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { CartModal } from './components/CartModal';
import { DirectOrderScreen } from './components/DirectOrderScreen';
import { MenuStorefrontScreen } from './components/MenuStorefrontScreen';
import { OutletsScreen } from './components/OutletsScreen';
import { AdminStaffPortal } from './components/AdminStaffPortal';
import { LoginModal } from './components/LoginModal';
import { ToastNotification, ToastItem } from './components/ToastNotification';
import { SyncStatusModal } from './components/SyncStatusModal';

import { CHEESEHOLIC_PRODUCTS, CHEESEHOLIC_OUTLETS } from './data/cheeseholicData';
import { calculateOrderTotals } from './utils/orderCalculator';
import { VariantStock, StockDispatchLog, DispatchStatus, dispatchStockTransfer } from './utils/inventoryManager';
import {
  DirectOrder,
  OrderStatus,
  StockLogEntry,
  isOrderPendingVerification,
  isOrderCompleted,
  isOrderCancelled,
} from './utils/orderManager';
import { matchesBranch, normalizeBranchId } from './utils/branchFilter';
import { canViewAdminDashboard, mapPostLoginTab, shouldNotifyStaffArrival } from './utils/authGuard';
import { AuthUserSession } from './components/LoginScreen';
import {
  fetchRemoteSync,
  createRemoteOrder,
  updateRemoteOrderStatus,
  updateRemoteStock,
  restockRemoteInventory,
  createRemoteDispatch,
  updateRemoteCourierStatus,
  loadLocalCache,
  saveLocalCache,
  logoutStaffAccount,
  SyncStatus,
} from './services/apiSync';
import {
  subscribeToOrders,
  subscribeToInventory,
  subscribeToDispatches,
  saveOrderToFirestore,
  updateOrderStatusInFirestore,
  saveInventoryToFirestore,
  saveDispatchToFirestore,
  updateDispatchStatusInFirestore,
  seedInitialFirestoreData,
} from './services/firebase';

export default function App() {
  // Navigation tab state: 'menu' | 'cabang' | 'order' | 'cart' | 'staff-portal'
  const [activeTab, setActiveTab] = useState<NavTab>('menu');

  // Currently logged-in staff/admin session (null by default so Admin Dashboard is hidden until login)
  const [currentSession, setCurrentSession] = useState<AuthUserSession | null>(null);

  // Load from local storage cache initially
  const initialCache = loadLocalCache();
  const [orders, setOrders] = useState<DirectOrder[]>(initialCache.orders);
  const [inventoryState, setInventoryState] = useState<Record<string, Record<string, VariantStock>>>(initialCache.inventory);
  const [dispatchLogs, setDispatchLogs] = useState<StockDispatchLog[]>(initialCache.dispatchLogs);
  const [stockLogs, setStockLogs] = useState<StockLogEntry[]>(initialCache.stockLogs || []);

  // Sync state
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connected');
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(() => !initialCache.orders.length);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Baru saja');
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Customer cart state
  const [cart, setCart] = useState<Record<string, number>>({
    'lotus-biscoff': 1,
    'choco-cheese': 1,
  });

  // Must start empty so the Checkout Drawer requires selecting a branch before Checkout becomes active
  const [selectedOutletId, setSelectedOutletId] = useState<string>('');
  const [isCartModalOpen, setIsCartModalOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);

  const prevOrderCountRef = useRef<number>(initialCache.orders.length);
  const prevDispatchStatusMapRef = useRef<Record<string, StockDispatchLog['status']>>(
    Object.fromEntries(initialCache.dispatchLogs.map((l) => [l.id, l.status]))
  );
  const currentSessionRef = useRef<AuthUserSession | null>(currentSession);
  currentSessionRef.current = currentSession;
  const mutationEpochRef = useRef<number>(0);

  // Toast Helper
  const addToast = useCallback((title: string, message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date();
    const timestamp = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const newToast: ToastItem = { id, title, message, type, timestamp };

    setToasts((prev) => [newToast, ...prev.slice(0, 4)]);

    // Auto-dismiss after 4.5s
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notifyArrivedDispatches = useCallback(
    (incomingLogs: StockDispatchLog[]) => {
      const prevMap = prevDispatchStatusMapRef.current;
      const newlyArrived: StockDispatchLog[] = [];

      for (const log of incomingLogs) {
        const prevStatus = prevMap[log.id];
        if (log.status === 'Selesai & Diterima' && prevStatus !== undefined && prevStatus !== 'Selesai & Diterima') {
          newlyArrived.push(log);
        }
        prevMap[log.id] = log.status;
      }

      const activeSession = currentSessionRef.current;
      for (const log of newlyArrived) {
        if (shouldNotifyStaffArrival(activeSession, log.targetOutletId, matchesBranch)) {
          addToast(
            `📦 Stok Baru Tiba (${log.id})`,
            `+${log.quantity} Box ${log.productName} telah tiba di ${log.targetOutletName} via ${log.courierName} dan stok otomatis bertambah.`,
            'success'
          );
        }
      }
    },
    [addToast]
  );

  // Synchronize with backend database API
  const syncWithDatabase = useCallback(async (isManual = false) => {
    const startEpoch = mutationEpochRef.current;
    try {
      if (isManual) setSyncStatus('syncing');
      const remoteData = await fetchRemoteSync();

      if (remoteData) {
        // Skip overwriting UI if a local mutation happened while this poll was in flight
        if (!isManual && mutationEpochRef.current !== startEpoch) {
          return;
        }

        setSyncStatus('connected');
        const now = new Date();
        setLastSyncTime(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} WIB`);

        // Check if there are new orders that weren't here before
        if (remoteData.orders.length > prevOrderCountRef.current) {
          const newestOrder = remoteData.orders[0];
          if (newestOrder && currentSession?.outletId && matchesBranch(currentSession.outletId, newestOrder.outletId)) {
            addToast(
              `🔔 Pesanan Baru Masuk (${newestOrder.id})`,
              `${newestOrder.customerName} memesan ${newestOrder.totalQty} box cheesecake di ${newestOrder.outletName}`,
              'order'
            );
          }
        }
        prevOrderCountRef.current = remoteData.orders.length;

        notifyArrivedDispatches(remoteData.dispatchLogs);

        setOrders(remoteData.orders);
        setInventoryState(remoteData.inventory);
        setDispatchLogs(remoteData.dispatchLogs);
        setStockLogs(remoteData.stockLogs || []);
        saveLocalCache(remoteData);

        if (isManual) {
          addToast('Sinkronisasi Sukses', 'Semua data cabang, dapur, dan pengiriman driver online telah disinkronkan.', 'success');
        }
      } else {
        setSyncStatus('offline');
      }
    } catch {
      setSyncStatus('offline');
    } finally {
      setIsInitialLoading(false);
    }
  }, [currentSession?.outletId, addToast, notifyArrivedDispatches]);

  // Firebase Firestore Real-time Subscriptions & Initial Seeding
  useEffect(() => {
    seedInitialFirestoreData();

    // Subscribe to real-time Orders
    const unsubOrders = subscribeToOrders((cloudOrders) => {
      if (cloudOrders && cloudOrders.length > 0) {
        setOrders(cloudOrders);
        setSyncStatus('connected');
      }
    });

    // Subscribe to real-time Inventory Matrix
    const unsubInv = subscribeToInventory((cloudInv) => {
      if (cloudInv && Object.keys(cloudInv).length > 0) {
        setInventoryState(cloudInv);
      }
    });

    // Subscribe to real-time Dispatch Logs
    const unsubDispatches = subscribeToDispatches((cloudDispatches) => {
      if (cloudDispatches && cloudDispatches.length > 0) {
        notifyArrivedDispatches(cloudDispatches);
        setDispatchLogs(cloudDispatches);
      }
    });

    return () => {
      unsubOrders();
      unsubInv();
      unsubDispatches();
    };
  }, [notifyArrivedDispatches]);

  // Polling loop: every 3.5s to keep all screens in real-time sync with API
  useEffect(() => {
    syncWithDatabase(false);
    const interval = setInterval(() => {
      syncWithDatabase(false);
    }, 3500);

    return () => clearInterval(interval);
  }, [syncWithDatabase]);

  // Handlers for Direct Orders (PENDING_VERIFICATION — stock deducted only upon outlet verification)
  const handleOrderCreated = async (newOrder: DirectOrder): Promise<DirectOrder | null> => {
    mutationEpochRef.current += 1;
    setOrders((prev) => [newOrder, ...prev]);

    // Persist to Server Database API
    const res = await createRemoteOrder(newOrder);
    if (!res.success && res.error) {
      setOrders((prev) => prev.filter((o) => o.id !== newOrder.id));
      throw new Error(res.error);
    }

    const finalOrder = res.order || newOrder;
    if (res.order) {
      setOrders((prev) => prev.map((o) => (o.id === newOrder.id ? finalOrder : o)));
    }
    if (res.inventory) {
      setInventoryState(res.inventory);
    }

    addToast(
      'Pesanan Berhasil Dibuat!',
      `Kode Pesanan: ${finalOrder.orderCode || finalOrder.id} • Menunggu Verifikasi ${finalOrder.outletName}`,
      'success'
    );

    // Persist to Cloud Firestore Database
    saveOrderToFirestore(finalOrder).catch((e) => console.warn('[Firestore] Order save:', e));
    return finalOrder;
  };

  const handleOrderVerified = useCallback(
    (payload: {
      order: DirectOrder;
      inventory?: Record<string, Record<string, VariantStock>>;
      stockLogs?: StockLogEntry[];
    }) => {
      mutationEpochRef.current += 1;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === payload.order.id || (o.orderCode && o.orderCode === payload.order.orderCode)
            ? payload.order
            : o
        )
      );
      if (payload.inventory) {
        setInventoryState(payload.inventory);
        const targetInv = payload.inventory[payload.order.outletId];
        if (targetInv) {
          saveInventoryToFirestore(payload.order.outletId, targetInv).catch((e) =>
            console.warn('[Firestore] Verified inv sync:', e)
          );
        }
      }
      if (payload.stockLogs) {
        setStockLogs(payload.stockLogs);
      }
      updateOrderStatusInFirestore(payload.order.id, payload.order.status, payload.order).catch((e) =>
        console.warn('[Firestore] Verified order sync:', e)
      );
      addToast(
        'Pesanan Diverifikasi',
        `Kode ${payload.order.orderCode || payload.order.id} selesai & stok ${payload.order.outletName} otomatis terpotong.`,
        'success'
      );
    },
    [addToast]
  );

  const handleRestockInventory = useCallback(
    async (outletId: string, productId: string, quantity: number, note?: string) => {
      mutationEpochRef.current += 1;
      const res = await restockRemoteInventory(outletId, productId, quantity, note);
      if (!res.success) {
        addToast('Gagal Restok', res.error || 'Tidak dapat memproses restok.', 'info');
        return { success: false, error: res.error };
      }
      if (res.inventory) {
        setInventoryState(res.inventory);
        if (res.inventory[outletId]) {
          saveInventoryToFirestore(outletId, res.inventory[outletId]).catch((e) =>
            console.warn('[Firestore] Restock sync:', e)
          );
        }
      }
      if (res.stockLogs) {
        setStockLogs(res.stockLogs);
      }
      addToast(
        'Restok Berhasil',
        res.message || `+${quantity} box ditambahkan ke stok cabang.`,
        'success'
      );
      return { success: true, message: res.message };
    },
    [addToast]
  );

  const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: OrderStatus,
    customToast?: { title: string; message: string }
  ) => {
    mutationEpochRef.current += 1;
    const targetOrder = orders.find((o) => o.id === orderId);
    const shouldDeductLocal =
      targetOrder &&
      !isOrderCompleted(targetOrder.status) &&
      !isOrderCancelled(targetOrder.status) &&
      isOrderCompleted(newStatus);

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );

    if (shouldDeductLocal && targetOrder) {
      const normOutletId = normalizeBranchId(targetOrder.outletId);
      const existingBranchStocks = inventoryState[normOutletId];
      if (existingBranchStocks) {
        const nextBranchStocks: Record<string, VariantStock> = { ...existingBranchStocks };
        targetOrder.items.forEach((item) => {
          const slot = nextBranchStocks[item.productId];
          if (slot) {
            nextBranchStocks[item.productId] = {
              ...slot,
              stock: Math.max(0, slot.stock - Math.max(0, item.qty)),
            };
          }
        });
        setInventoryState((prev) => ({
          ...prev,
          [normOutletId]: nextBranchStocks,
        }));
        saveInventoryToFirestore(normOutletId, nextBranchStocks).catch((e) =>
          console.warn('[Firestore] KDS inv sync:', e)
        );
      }
    }

    if (customToast) {
      addToast(customToast.title, customToast.message, 'success');
    } else {
      addToast('Status Diperbarui', `Pesanan ${orderId} diubah menjadi "${newStatus}"`, 'info');
    }

    // Persist to Cloud Firestore & Server API
    updateOrderStatusInFirestore(orderId, newStatus, targetOrder).catch((e) =>
      console.warn('[Firestore] Order status:', e)
    );
    const remoteRes = await updateRemoteOrderStatus(orderId, newStatus);
    if (remoteRes.success) {
      if (remoteRes.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? remoteRes.order! : o)));
      }
      if (remoteRes.inventory) {
        setInventoryState(remoteRes.inventory);
      }
      if (remoteRes.stockLogs) {
        setStockLogs(remoteRes.stockLogs);
      }
    }
  };

  // Handlers for Stock Adjustments & Dispatches
  const handleUpdateStock = async (outletId: string, productId: string, newStock: number) => {
    mutationEpochRef.current += 1;
    const existingOutletStocks = inventoryState[outletId];
    const updatedOutletStocks: Record<string, VariantStock> | null =
      existingOutletStocks && existingOutletStocks[productId]
        ? {
            ...existingOutletStocks,
            [productId]: {
              ...existingOutletStocks[productId],
              stock: newStock,
            },
          }
        : null;

    setInventoryState((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      if (copy[outletId] && copy[outletId][productId]) {
        copy[outletId][productId].stock = newStock;
      }
      return copy;
    });

    addToast('Stok Diperbarui', `Stok ${productId} diubah menjadi ${newStock} box`, 'sync');
    if (updatedOutletStocks) {
      saveInventoryToFirestore(outletId, updatedOutletStocks).catch((e) =>
        console.warn('[Firestore] Stock save:', e)
      );
    }
    await updateRemoteStock(outletId, productId, newStock);
  };

  const handleAddDispatchLog = async (newLog: StockDispatchLog) => {
    mutationEpochRef.current += 1;
    setDispatchLogs((prev) => [newLog, ...prev]);

    if (newLog.status === 'Selesai & Diterima') {
      const res = dispatchStockTransfer(inventoryState, newLog);
      if (res.success) {
        setInventoryState(res.updatedStocks);
        if (res.updatedStocks[newLog.targetOutletId]) {
          saveInventoryToFirestore(newLog.targetOutletId, res.updatedStocks[newLog.targetOutletId]).catch((e) =>
            console.warn('[Firestore] Stock dispatch:', e)
          );
        }
      }
    }

    addToast(
      '🛵 Pengiriman Dapur Dicatat',
      `+${newLog.quantity} Box ${newLog.productName} dikirim via ${newLog.courierName} ke ${newLog.targetOutletName}`,
      'order'
    );

    // Persist to Cloud Firestore & Server API
    saveDispatchToFirestore(newLog).catch((e) => console.warn('[Firestore] Dispatch log:', e));
    saveLocalCache({
      orders,
      inventory: inventoryState,
      dispatchLogs: [newLog, ...dispatchLogs],
      lastUpdated: new Date().toISOString(),
      version: Date.now(),
    });
    await createRemoteDispatch(newLog);
  };

  const handleUpdateCourierStatus = async (
    logId: string,
    newStatus: DispatchStatus
  ) => {
    mutationEpochRef.current += 1;
    const existingLog = dispatchLogs.find((l) => l.id === logId);
    const targetUpdatedLog: StockDispatchLog | null = existingLog
      ? { ...existingLog, status: newStatus }
      : null;

    let targetUpdatedStocks: Record<string, Record<string, VariantStock>> | null = null;
    if (existingLog && targetUpdatedLog && newStatus === 'Selesai & Diterima' && existingLog.status !== 'Selesai & Diterima') {
      const res = dispatchStockTransfer(inventoryState, targetUpdatedLog);
      if (res.success) {
        targetUpdatedStocks = res.updatedStocks;
      }
    }

    const nextLogs = dispatchLogs.map((log) => (log.id === logId ? { ...log, status: newStatus } : log));
    setDispatchLogs(nextLogs);
    if (targetUpdatedStocks) {
      setInventoryState(targetUpdatedStocks);
    }
    prevDispatchStatusMapRef.current[logId] = newStatus;

    if (newStatus === 'Selesai & Diterima' && targetUpdatedLog) {
      addToast(
        `📦 Stok Tiba di ${targetUpdatedLog.targetOutletName}`,
        `+${targetUpdatedLog.quantity} Box ${targetUpdatedLog.productName} telah diterima dan ditambahkan ke stok cabang.`,
        'success'
      );
    } else if (newStatus === 'Tiba di Outlet' && targetUpdatedLog) {
      addToast(
        `🛵 Driver Tiba di ${targetUpdatedLog.targetOutletName}`,
        `${targetUpdatedLog.courierName} membawa +${targetUpdatedLog.quantity} Box ${targetUpdatedLog.productName}. Silakan konfirmasi terima barang.`,
        'info'
      );
    } else {
      addToast(
        'Status Pengiriman Terupdate',
        `Pengiriman Driver Online #${logId} sekarang: "${newStatus}"`,
        'info'
      );
    }

    if (targetUpdatedLog) {
      updateDispatchStatusInFirestore(logId, newStatus, targetUpdatedLog).catch((e) =>
        console.warn('[Firestore] Courier update:', e)
      );
    }
    if (targetUpdatedStocks && targetUpdatedLog) {
      const outletId = targetUpdatedLog.targetOutletId;
      if (targetUpdatedStocks[outletId]) {
        saveInventoryToFirestore(outletId, targetUpdatedStocks[outletId]).catch((e) =>
          console.warn('[Firestore] Stock delivery update:', e)
        );
      }
    }

    const remoteRes = await updateRemoteCourierStatus(logId, newStatus);
    if (remoteRes.success && remoteRes.inventory) {
      setInventoryState(remoteRes.inventory);
      saveLocalCache({
        orders,
        inventory: remoteRes.inventory,
        dispatchLogs: nextLogs,
        lastUpdated: new Date().toISOString(),
        version: Date.now(),
      });
    }
  };

  // Cart operations
  const updateQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const current = prev[productId] || 0;
      const next = current + delta;
      const copy = { ...prev };
      if (next <= 0) {
        delete copy[productId];
      } else {
        copy[productId] = next;
      }
      return copy;
    });
  };

  const setCartDirect = (newCart: Record<string, number>) => {
    setCart(newCart);
  };

  const clearCart = () => {
    setCart({});
  };

  const totals = calculateOrderTotals(cart, CHEESEHOLIC_PRODUCTS);

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'cart') {
      setIsCartModalOpen(true);
    } else if (tab === 'staff-portal' && !canViewAdminDashboard(currentSession)) {
      setIsLoginModalOpen(true);
    } else {
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isStaffLoggedIn = canViewAdminDashboard(currentSession);

  const currentOutlet = CHEESEHOLIC_OUTLETS.find((o) =>
    matchesBranch(o.id, currentSession?.outletId || selectedOutletId)
  ) || CHEESEHOLIC_OUTLETS[0];

  const unreadOrdersForOutlet = orders.filter(
    (o) => matchesBranch(o.outletId, currentOutlet.id) && isOrderPendingVerification(o.status)
  ).length;

  return (
    <div className="min-h-screen bg-[#FFCC00] font-body text-[#311309] flex flex-col antialiased">
      {/* Floating Micro-interaction Toasts */}
      <ToastNotification toasts={toasts} onDismiss={removeToast} />

      {/* Top Fixed Header */}
      <Header
        cartCount={totals.totalQty}
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        openCartModal={() => setIsCartModalOpen(true)}
        openLoginModal={() => setIsLoginModalOpen(true)}
        openSyncModal={() => setIsSyncModalOpen(true)}
        currentUser={currentSession}
        newOrdersCount={unreadOrdersForOutlet}
        syncStatus={syncStatus}
      />

      {/* Main Content Area with Page Transition */}
      <main className="flex-1 w-full pt-16">
        <div
          key={activeTab === 'staff-portal' && !isStaffLoggedIn ? 'menu' : activeTab}
          data-testid="page-transition-container"
          className="page-transition-enter"
        >
          {(activeTab === 'menu' || (activeTab === 'staff-portal' && !isStaffLoggedIn)) && (
            <MenuStorefrontScreen
              products={CHEESEHOLIC_PRODUCTS}
              outlets={CHEESEHOLIC_OUTLETS}
              cart={cart}
              updateQty={updateQty}
              selectedOutletId={selectedOutletId}
              setSelectedOutletId={setSelectedOutletId}
              inventoryState={inventoryState}
              onOpenCheckoutDrawer={() => setIsCartModalOpen(true)}
              onGoToCabang={() => setActiveTab('cabang')}
              onGoToAdmin={() => handleTabChange('staff-portal')}
              isStaffLoggedIn={isStaffLoggedIn}
              isLoading={isInitialLoading}
            />
          )}

          {activeTab === 'order' && (
            <DirectOrderScreen
              products={CHEESEHOLIC_PRODUCTS}
              outlets={CHEESEHOLIC_OUTLETS}
              cart={cart}
              updateQty={updateQty}
              setCartDirect={setCartDirect}
              clearCart={clearCart}
              selectedOutletId={selectedOutletId || 'kedaton'}
              setSelectedOutletId={setSelectedOutletId}
              inventoryState={inventoryState}
              onOrderCreated={handleOrderCreated}
            />
          )}

          {activeTab === 'cabang' && (
            <OutletsScreen
              outlets={CHEESEHOLIC_OUTLETS}
              onSelectOutletForOrder={(outletId) => {
                setSelectedOutletId(outletId);
                setActiveTab('menu');
                setIsCartModalOpen(true);
              }}
            />
          )}

          {activeTab === 'staff-portal' && isStaffLoggedIn && (
            <AdminStaffPortal
              products={CHEESEHOLIC_PRODUCTS}
              outlets={CHEESEHOLIC_OUTLETS}
              currentSession={currentSession}
              onLoginSuccess={(session) => {
                setCurrentSession(session);
                addToast('Login Berhasil', `Selamat datang di terminal ${session.name}`, 'success');
              }}
              onLogout={() => {
                void logoutStaffAccount();
                setCurrentSession(null);
                setActiveTab('menu');
                addToast('Keluar', 'Anda telah keluar dari akun staf.', 'info');
              }}
              openLoginModal={() => setIsLoginModalOpen(true)}
              orders={orders}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onOrderVerified={handleOrderVerified}
              inventoryState={inventoryState}
              onUpdateStock={handleUpdateStock}
              onRestockInventory={handleRestockInventory}
              dispatchLogs={dispatchLogs}
              stockLogs={stockLogs}
              onAddDispatchLog={handleAddDispatchLog}
              onUpdateCourierStatus={handleUpdateCourierStatus}
              onNavigateToTab={(tab) => handleTabChange(tab as NavTab)}
              syncStatus={syncStatus}
              openSyncModal={() => setIsSyncModalOpen(true)}
            />
          )}
        </div>
      </main>

      {/* Slide-Over Checkout Drawer */}
      <CartModal
        isOpen={isCartModalOpen}
        onClose={() => setIsCartModalOpen(false)}
        cart={cart}
        products={CHEESEHOLIC_PRODUCTS}
        outlets={CHEESEHOLIC_OUTLETS}
        selectedOutletId={selectedOutletId}
        setSelectedOutletId={setSelectedOutletId}
        inventoryState={inventoryState}
        updateQty={updateQty}
        clearCart={clearCart}
        onOrderCreated={handleOrderCreated}
        onProceedToDirectOrder={() => setActiveTab('order')}
      />

      {/* Login Modal Drawer */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        currentSession={currentSession}
        onLoginSuccess={(session) => {
          setCurrentSession(session);
          addToast('Login Berhasil', `Selamat datang ${session.name}`, 'success');
        }}
        onLogout={() => {
          void logoutStaffAccount();
          setCurrentSession(null);
          setActiveTab('menu');
          setIsLoginModalOpen(false);
          addToast('Keluar', 'Anda telah keluar dari sesi.', 'info');
        }}
        onNavigateToTab={(tab) => {
          const nextTab = mapPostLoginTab(tab);
          setActiveTab(nextTab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Sync Status & API Key Modal */}
      <SyncStatusModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        syncStatus={syncStatus}
        lastSyncTime={lastSyncTime}
        totalOrders={orders.length}
        totalDispatches={dispatchLogs.length}
        onManualSync={() => syncWithDatabase(true)}
      />

      {/* Mobile Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        cartCount={totals.totalQty}
        currentUser={currentSession}
        newOrdersCount={unreadOrdersForOutlet}
        openLoginModal={() => setIsLoginModalOpen(true)}
      />
    </div>
  );
}
