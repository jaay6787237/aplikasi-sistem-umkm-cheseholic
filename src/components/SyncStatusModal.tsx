import React, { useState } from 'react';
import { sounds } from '../utils/soundEffects';

interface SyncStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncStatus: 'connected' | 'syncing' | 'offline' | 'error';
  lastSyncTime: string;
  totalOrders: number;
  totalDispatches: number;
  onManualSync: () => Promise<void>;
}

export const SyncStatusModal: React.FC<SyncStatusModalProps> = ({
  isOpen,
  onClose,
  syncStatus,
  lastSyncTime,
  totalOrders,
  totalDispatches,
  onManualSync,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);

  if (!isOpen) return null;

  const handleSyncClick = async () => {
    setIsSyncing(true);
    sounds.playPop();
    await onManualSync();
    setTimeout(() => {
      setIsSyncing(false);
      sounds.playSuccess();
    }, 500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#311309]/15 relative max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#311309] text-[#FFCC00] flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-2xl">cloud_sync</span>
            </div>
            <div>
              <h3 id="sync-modal-title" className="font-headline font-black text-base text-[#311309]">
                Status Sinkronisasi Cabang
              </h3>
              <p className="text-[11px] text-gray-500">Pembaruan real-time multi-outlet &amp; dapur</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sounds.playPop();
              onClose();
            }}
            aria-label="Tutup panel sinkronisasi"
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Live Status Banner */}
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
            <div>
              <span className="text-xs font-bold text-emerald-800 uppercase block font-headline">
                {syncStatus === 'connected' ? 'Terhubung Real-time' : syncStatus.toUpperCase()}
              </span>
              <p className="text-[11px] text-emerald-950 font-medium">
                Sinkronisasi terakhir: {lastSyncTime}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSyncClick}
            disabled={isSyncing}
            className="py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-headline font-bold flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer active:scale-95 transition-all"
          >
            <span className={`material-symbols-outlined text-sm ${isSyncing ? 'animate-spin' : ''}`}>
              sync
            </span>
            <span>{isSyncing ? 'Sinkron...' : 'Sinkronkan'}</span>
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5 mb-5 text-center">
          <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] text-gray-500 font-bold uppercase block">Cabang Aktif</span>
            <span className="text-lg font-black font-headline text-[#311309]">5 Cabang</span>
          </div>
          <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] text-gray-500 font-bold uppercase block">Pesanan</span>
            <span className="text-lg font-black font-headline text-[#311309]">{totalOrders}</span>
          </div>
          <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-[10px] text-gray-500 font-bold uppercase block">Batch Dapur</span>
            <span className="text-lg font-black font-headline text-[#311309]">{totalDispatches}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playPop();
            onClose();
          }}
          className="w-full py-3 bg-[#311309] hover:bg-[#4a1d0f] text-[#FFCC00] rounded-2xl font-headline font-extrabold text-sm shadow-md transition-all active:scale-95 cursor-pointer"
        >
          Tutup
        </button>
      </div>
    </div>
  );
};
