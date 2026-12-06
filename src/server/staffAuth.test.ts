import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAFF_ACCOUNTS,
  authenticateStaffCredentials,
  issueStaffToken,
  verifyStaffToken,
  canStaffAccessBranch,
} from './staffAuth.ts';

test('Every outlet branch, central kitchen, and admin has unique scrypt-authenticated credentials', () => {
  const pairs: Array<[string, string, string]> = [
    ['dapur.pusat', 'Ch#Dapur!8492', 'kitchen'],
    ['outlet.kedaton', 'Ch#Kdt!7319', 'outlet'],
    ['outlet.pahoman', 'Ch#Phm!5824', 'outlet'],
    ['outlet.uin', 'Ch#Uin!4691', 'outlet'],
    ['outlet.korpri', 'Ch#Krp!9147', 'outlet'],
    ['outlet.navara', 'Ch#Nvr!6258', 'outlet'],
    ['admin.pusat', 'Ch#Adm!3075', 'admin'],
  ];

  assert.equal(STAFF_ACCOUNTS.length, pairs.length);

  const uniquePasswords = new Set(pairs.map(([, pwd]) => pwd));
  assert.equal(uniquePasswords.size, pairs.length);

  for (const [username, password, expectedRole] of pairs) {
    const acc = authenticateStaffCredentials(username, password);
    assert.ok(acc, `Expected valid auth for ${username}`);
    assert.equal(acc.role, expectedRole);

    // Wrong password must always fail
    assert.equal(authenticateStaffCredentials(username, `${password}_wrong`), null);
    // Cross-branch password reuse must always fail
    const otherPassword = pairs.find(([u]) => u !== username)![1];
    assert.equal(authenticateStaffCredentials(username, otherPassword), null);
  }
});

test('HMAC staff session token verifies cleanly and enforces branch isolation', () => {
  const kedaton = authenticateStaffCredentials('outlet.kedaton', 'Ch#Kdt!7319');
  assert.ok(kedaton);

  const token = issueStaffToken(kedaton);
  const decoded = verifyStaffToken(token);
  assert.ok(decoded);
  assert.equal(decoded.username, 'outlet.kedaton');
  assert.equal(decoded.outletId, 'kedaton');

  // Tampered token must fail
  assert.equal(verifyStaffToken(`${token}x`), null);

  // Branch access control
  assert.equal(canStaffAccessBranch(decoded, 'kedaton'), true);
  assert.equal(canStaffAccessBranch(decoded, 'pahoman'), false);
  assert.equal(canStaffAccessBranch(decoded, 'uin-sukarame'), false);

  const kitchen = authenticateStaffCredentials('dapur.pusat', 'Ch#Dapur!8492');
  assert.ok(kitchen);
  const kitchenPayload = verifyStaffToken(issueStaffToken(kitchen))!;
  assert.equal(canStaffAccessBranch(kitchenPayload, 'pahoman'), true);
});
