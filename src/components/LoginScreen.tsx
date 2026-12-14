/**
 * Enterprise Login & Staff Access Directory Screen for Cheeseholic
 * Authenticates each of the 5 outlet branches, central kitchen, and management admin via server-side API.
 */

import { useEffect, useState } from 'react';
import { Outlet } from '../utils/orderCalculator';
import { CHEESEHOLIC_ACCOUNTS } from '../data/userAccounts';
import { loginStaffAccount, logoutStaffAccount, warmupAuthServer } from '../services/apiSync';

export interface AuthUserSession {
  username: string;
  name: string;
  role: 'outlet' | 'kitchen' | 'admin';
  outletId?: string;
  badgeColor: string;
  loggedInAt: string;
}

interface LoginScreenProps {
  outlets: Outlet[];
  currentSession: AuthUserSession | null;
  onLoginSuccess: (session: AuthUserSession) => void;
  onLogout: () => void;
  onNavigateToTab: (tab: 'order' | 'menu' | 'cabang' | 'outlet-terminal' | 'admin' | 'kitchen') => void;
}

export function LoginScreen({
  currentSession,
  onLoginSuccess,
  onLogout,
  onNavigateToTab,
}: LoginScreenProps) {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!currentSession) {
      void warmupAuthServer();
    }
  }, [currentSession]);

  const handleFormLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage('Mohon masukkan username dan password akun resmi Anda.');
      return;
    }

    setIsSubmitting(true);
    const result = await loginStaffAccount(username, password);
    setIsSubmitting(false);

    if (!result.success || !result.user) {
      setErrorMessage(result.error || 'Username atau password tidak valid.');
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

    if (session.role === 'outlet') onNavigateToTab('outlet-terminal');
    else if (session.role === 'kitchen') onNavigateToTab('kitchen');
    else onNavigateToTab('admin');
  };

  const handleSignOut = async () => {
    await logoutStaffAccount();
    setUsername('');
    setPassword('');
    onLogout();
  };

  // Authenticated Staff / Admin Access Overview (never displays passwords or simulation buttons)
  if (currentSession) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-300">
        <div className="p-6 rounded-2xl bg-gradient-to-r from-[#311309] to-[#4b1e0f] text-white shadow-sm border border-[#FFCC00]/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFCC00] text-[#311309] flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-2xl">verified_user</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-emerald-500 text-white">
                  Sesi Terverifikasi
                </span>
                <span className="text-xs text-[#FFCC00] font-mono">@{currentSession.username}</span>
              </div>
              <h2 className="font-headline font-extrabold text-white text-lg mt-0.5">
                {currentSession.name}
              </h2>
              <p className="text-xs text-amber-100/75">Masuk pukul {currentSession.loggedInAt}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (currentSession.role === 'outlet') onNavigateToTab('outlet-terminal');
                else if (currentSession.role === 'kitchen') onNavigateToTab('kitchen');
                else onNavigateToTab('admin');
              }}
              className="py-2.5 px-4 bg-[#FFCC00] hover:bg-[#FFA800] text-[#311309] rounded-xl font-headline font-extrabold text-xs shadow-xs transition-colors cursor-pointer"
            >
              Buka Ruang Kerja
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="py-2.5 px-4 bg-white/10 hover:bg-white/20 text-rose-200 rounded-xl font-headline font-bold text-xs transition-colors cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Registered Branch & Central Kitchen Access Directory (Usernames & Roles Only) */}
        <div className="bg-white rounded-2xl p-6 shadow-xs border border-[#311309]/10">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100 mb-4">
            <div>
              <h3 className="font-headline font-extrabold text-base text-[#311309]">
                Direktori Akses Cabang &amp; Dapur Pusat
              </h3>
              <p className="text-xs text-[#5C4033]">
                Setiap outlet cabang, dapur utama, dan manajemen pusat menggunakan username dan kata sandi terpisah.
              </p>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
              {CHEESEHOLIC_ACCOUNTS.length} Unit Terdaftar
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CHEESEHOLIC_ACCOUNTS.map((acc) => {
              const isCurrent = acc.username === currentSession.username;
              return (
                <div
                  key={acc.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'border-[#EA580C] bg-[#FFFDF2]'
                      : 'border-gray-100 bg-gray-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline font-bold text-sm text-[#311309] truncate">
                      {acc.name}
                    </span>
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${acc.badgeColor}`}>
                      {acc.role.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-[#5C4033] mt-1">
                    Username: <strong className="text-[#311309]">{acc.username}</strong>
                  </p>
                  {acc.locationDesc && (
                    <p className="text-[11px] text-gray-500 mt-1 line-clamp-1">{acc.locationDesc}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated Enterprise Login Screen
  return (
    <div className="pb-24 max-w-md mx-auto px-4 pt-6 animate-in fade-in duration-300">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-[#311309]/10">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#311309] text-[#FFCC00] flex items-center justify-center mx-auto mb-3 shadow-sm">
            <span className="material-symbols-outlined text-2xl">shield_lock</span>
          </div>
          <h1 className="text-2xl font-black font-headline text-[#311309]">
            Portal Staf Cheeseholic
          </h1>
          <p className="text-xs text-[#5C4033] mt-1">
            Masuk menggunakan username &amp; password resmi outlet cabang atau dapur pusat Anda.
          </p>
        </div>

        <form onSubmit={handleFormLogin} noValidate className="space-y-4">
          <div>
            <label htmlFor="portal-staff-username" className="block text-xs font-bold text-[#311309] mb-1.5">
              Username Akun
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg">
                person
              </span>
              <input
                id="portal-staff-username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="outlet.kedaton / dapur.pusat"
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#311309] focus:ring-2 focus:ring-[#FFCC00]/50 transition-all font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="portal-staff-password" className="block text-xs font-bold text-[#311309] mb-1.5">
              Password Akun
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg">
                lock
              </span>
              <input
                id="portal-staff-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password..."
                className="w-full pl-10 pr-10 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#311309] focus:ring-2 focus:ring-[#FFCC00]/50 transition-all font-mono"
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
              <span className="material-symbols-outlined text-base text-rose-600 shrink-0 mt-0.5">error</span>
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-headline font-extrabold text-sm rounded-xl shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className={`material-symbols-outlined text-lg ${isSubmitting ? 'animate-spin' : ''}`}>
              {isSubmitting ? 'progress_activity' : 'login'}
            </span>
            <span>{isSubmitting ? 'Memverifikasi Kredensial...' : 'Masuk ke Portal Operasional'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
