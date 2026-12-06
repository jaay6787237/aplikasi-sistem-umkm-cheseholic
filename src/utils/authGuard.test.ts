import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canViewAdminDashboard,
  mapPostLoginTab,
  shouldNotifyStaffArrival,
  isCentralMonitoringRole,
  canAccessMonthlyReport,
  canMutateBranchOperations,
  canMutateKitchenOperations,
} from './authGuard';
import { matchesBranch } from './branchFilter';

test('canViewAdminDashboard hides Admin Dashboard when logged out and allows authenticated staff/admin', () => {
  assert.equal(canViewAdminDashboard(null), false);

  assert.equal(
    canViewAdminDashboard({
      username: 'admin.pusat',
      name: 'Admin Pusat',
      role: 'admin',
      badgeColor: '',
      loggedInAt: '08:00 WIB',
    }),
    true
  );

  assert.equal(
    canViewAdminDashboard({
      username: 'outlet.kedaton',
      name: 'Kasir Kedaton',
      role: 'outlet',
      outletId: 'kedaton',
      badgeColor: '',
      loggedInAt: '08:00 WIB',
    }),
    true
  );

  assert.equal(
    canViewAdminDashboard({
      username: 'dapur.pusat',
      name: 'Tim Dapur',
      role: 'kitchen',
      badgeColor: '',
      loggedInAt: '08:00 WIB',
    }),
    true
  );
});

test('mapPostLoginTab maps staff role targets to staff-portal cleanly', () => {
  assert.equal(mapPostLoginTab('admin'), 'staff-portal');
  assert.equal(mapPostLoginTab('outlet-terminal'), 'staff-portal');
  assert.equal(mapPostLoginTab('kitchen'), 'staff-portal');
  assert.equal(mapPostLoginTab('menu'), 'menu');
  assert.equal(mapPostLoginTab('cabang'), 'cabang');
  assert.equal(mapPostLoginTab('order'), 'order');
});

test('shouldNotifyStaffArrival blocks internal arrival toasts when logged out and scopes outlet staff', () => {
  assert.equal(shouldNotifyStaffArrival(null, 'pahoman', matchesBranch), false);

  const kedatonSession = {
    username: 'outlet.kedaton',
    name: 'Kasir Kedaton',
    role: 'outlet' as const,
    outletId: 'kedaton',
    badgeColor: '',
    loggedInAt: '08:00 WIB',
  };
  assert.equal(shouldNotifyStaffArrival(kedatonSession, 'kedaton', matchesBranch), true);
  assert.equal(shouldNotifyStaffArrival(kedatonSession, 'pahoman', matchesBranch), false);

  const adminSession = {
    username: 'admin.pusat',
    name: 'Admin Pusat',
    role: 'admin' as const,
    badgeColor: '',
    loggedInAt: '08:00 WIB',
  };
  assert.equal(shouldNotifyStaffArrival(adminSession, 'pahoman', matchesBranch), true);
});

test('central staff (admin) is strictly read-only monitoring and has exclusive monthly report access', () => {
  const adminSession = {
    username: 'admin.pusat',
    name: 'Admin Pusat',
    role: 'admin' as const,
    badgeColor: '',
    loggedInAt: '08:00 WIB',
  };
  const outletSession = {
    username: 'outlet.kedaton',
    name: 'Outlet Kedaton',
    role: 'outlet' as const,
    outletId: 'kedaton',
    badgeColor: '',
    loggedInAt: '08:00 WIB',
  };
  const kitchenSession = {
    username: 'dapur.pusat',
    name: 'Pusat Produksi',
    role: 'kitchen' as const,
    badgeColor: '',
    loggedInAt: '08:00 WIB',
  };

  assert.equal(isCentralMonitoringRole(adminSession), true);
  assert.equal(isCentralMonitoringRole(outletSession), false);
  assert.equal(isCentralMonitoringRole(kitchenSession), false);

  assert.equal(canAccessMonthlyReport(null), false);
  assert.equal(canAccessMonthlyReport(outletSession), false);
  assert.equal(canAccessMonthlyReport(kitchenSession), false);
  assert.equal(canAccessMonthlyReport(adminSession), true);

  assert.equal(canMutateBranchOperations(adminSession), false);
  assert.equal(canMutateBranchOperations(outletSession), true);

  assert.equal(canMutateKitchenOperations(adminSession), false);
  assert.equal(canMutateKitchenOperations(kitchenSession), true);
});
