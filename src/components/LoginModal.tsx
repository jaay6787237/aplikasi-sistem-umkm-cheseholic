import React, { useEffect, useState } from 'react';
import { AuthUserSession } from './LoginScreen';
import { loginStaffAccount, logoutStaffAccount, warmupAuthServer } from '../services/apiSync';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession: AuthUserSession | null;
  onLoginSuccess: (session: AuthUserSession) => void;
  onLogout: () => void;
  onNavigateToTab: (tab: 'order' | 'menu' | 'cabang' | 'outlet-terminal' | 'admin' | 'kitchen') => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  onLoginSuccess,
  onLogout,
  onNavigateToTab,
}) => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      void warmupAuthServer();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const navigateForRole = (role: AuthUserSession['role']) => {
    if (role === 'outlet') onNavigateToTab('outlet-terminal');
    else if (role === 'kitchen') onNavigateToTab('kitchen');
    else onNavigateToTab('admin');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage('Mohon masukkan username dan password akun cabang atau dapur pusat.');
      return;
    }

    setIsSubmitting(true);
    const result = await loginStaffAccount(username, password);
    setIsSubmitting(false);

    if (!result.success || !result.user) {
      setErrorMessage(result.error || 'Username atau password tidak sesuai.');
      return;
    }

    const session: AuthUserSession = {
      username: result.user.username,
      name: result.user.name,
      role: result.user.role,
      outletId: result.user.outletId,
      badgeColor: result.user.badgeColor,
      loggedInAt: result.user.loggedInAt,
    };

    setPassword('');
    onLoginSuccess(session);
    onClose();
    navigateForRole(session.role);
  };

  const handleLogoutClick = async () => {
    await logoutStaffAccount();
    setUsername('');
    setPassword('');
    setErrorMessage(null);
    onLogout();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-login-modal-title"
    >
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-[#311309]/15 flex flex-col">
        {/* Header */}
        <div className="bg-[#311309] text-white px-6 py-5 flex items-center justify-between border-b border-[#FFCC00]/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFCC00] text-[#311309] flex items-center justify-center shadow-xs shrink-0">
              <span className="material-symbols-outlined text-xl">verified_user</span>
            </div>
            <div>
              <h3 id="staff-login-modal-title" className="font-headline font-extrabold text-base text-white">
                Portal Autentikasi Staf
              </h3>
              <p className="text-[11px] text-amber-100/80">
                Terminal Outlet Cabang, Dapur Pusat &amp; Manajemen
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog login"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {currentSession && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-bold text-emerald-800 uppercase tracking-wider text-[10px] block">
                  Sesi Aktif Terautentikasi
                </span>
                <span className="font-headline font-extrabold text-[#311309] text-sm block truncate">
                  {currentSession.name}
                </span>
                <span className="text-[#5C4033] font-mono text-[11px] block">
                  @{currentSession.username} • {currentSession.loggedInAt}
                </span>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigateForRole(currentSession.role);
                  }}
                  className="py-1.5 px-3 bg-[#311309] hover:bg-[#4a1d0f] text-[#FFCC00] font-headline font-bold rounded-xl text-xs cursor-pointer transition-colors"
                >
                  Buka Portal
                </button>
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="py-1.5 px-3 bg-rose-100 hover:bg-rose-200 text-rose-800 font-headline font-bold rounded-xl text-xs cursor-pointer transition-colors"
                >
                  Keluar
                </button>
              </div>
            </div>
          )}

          {/* Enterprise Credentials Form */}
          <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="modal-staff-username" className="block text-xs font-bold text-[#311309] mb-1.5">
                Username Cabang / Dapur
              </label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg">
                  badge
                </span>
                <input
                  id="modal-staff-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="outlet.kedaton / dapur.pusat"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-[#311309] focus:outline-none focus:border-[#311309] focus:ring-2 focus:ring-[#FFCC00]/50 transition-all font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="modal-staff-password" className="block text-xs font-bold text-[#311309] mb-1.5">
                Password Akun
              </label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg">
                  lock
                </span>
                <input
                  id="modal-staff-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password..."
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 text-sm text-[#311309] focus:outline-none focus:border-[#311309] focus:ring-2 focus:ring-[#FFCC00]/50 transition-all font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#311309] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2"
              >
                <span className="material-symbols-outlined text-base shrink-0 mt-0.5">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-headline font-extrabold text-sm rounded-xl shadow-md cursor-pointer transition-all active:scale-[0.99] flex items-center justify-center gap-2"
            >
              <span className={`material-symbols-outlined text-lg ${isSubmitting ? 'animate-spin' : ''}`}>
                {isSubmitting ? 'progress_activity' : 'login'}
              </span>
              <span>{isSubmitting ? 'Memverifikasi Kredensial...' : 'Masuk ke Portal Operasional'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-gray-100 flex items-center gap-2 text-[11px] text-gray-500">
            <span className="material-symbols-outlined text-sm text-emerald-600 shrink-0">shield_lock</span>
            <span>
              Kredensial diverifikasi terenkripsi per outlet cabang &amp; dapur pusat. Hubungi admin pusat untuk reset password.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
