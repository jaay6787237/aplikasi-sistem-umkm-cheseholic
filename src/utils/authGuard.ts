import type { AuthUserSession } from '../components/LoginScreen';

export type AppNavTab = 'menu' | 'cabang' | 'order' | 'cart' | 'staff-portal';

/**
 * Admin Dashboard and staff operations are strictly hidden unless a valid staff/admin session is logged in.
 */
export function canViewAdminDashboard(session: AuthUserSession | null): boolean {
  if (!session) return false;
  return (
    session.role === 'admin' ||
    session.role === 'outlet' ||
    session.role === 'kitchen'
  );
}

/**
 * Maps post-login portal destinations to the main app navigation tab.
 */
export function mapPostLoginTab(target: string): AppNavTab {
  if (
    target === 'admin' ||
    target === 'outlet-terminal' ||
    target === 'kitchen' ||
    target === 'staff-portal'
  ) {
    return 'staff-portal';
  }
  if (target === 'order' || target === 'cabang' || target === 'menu' || target === 'cart') {
    return target;
  }
  return 'menu';
}

/**
 * Staff stock arrival notifications must never be shown to unauthenticated storefront customers.
 */
export function shouldNotifyStaffArrival(
  session: AuthUserSession | null,
  targetOutletId: string,
  matchesBranchFn: (a: string, b: string) => boolean
): boolean {
  if (!canViewAdminDashboard(session)) return false;
  if (!session?.outletId) return true;
  return matchesBranchFn(targetOutletId, session.outletId);
}

/**
 * Staf Pusat (role: 'admin') operates strictly in read-only monitoring mode across branches & production.
 */
export function isCentralMonitoringRole(session: AuthUserSession | null): boolean {
  return session?.role === 'admin';
}

/**
 * Laporan Bulanan is strictly exclusive to Admin Pusat (role: 'admin') only.
 */
export function canAccessMonthlyReport(session: AuthUserSession | null): boolean {
  return session?.role === 'admin';
}

/**
 * Only branch outlet staff can mutate branch orders, adjust local stock, or confirm stock arrivals.
 */
export function canMutateBranchOperations(session: AuthUserSession | null): boolean {
  return session?.role === 'outlet';
}

/**
 * Only Central Kitchen staff can mutate KDS tickets and dispatch stock batches.
 */
export function canMutateKitchenOperations(session: AuthUserSession | null): boolean {
  return session?.role === 'kitchen';
}
