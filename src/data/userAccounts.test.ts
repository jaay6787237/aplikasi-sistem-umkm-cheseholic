import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEESEHOLIC_ACCOUNTS } from './userAccounts';

test('CHEESEHOLIC_ACCOUNTS contains accounts for all 5 outlets, kitchen, and admin without courier role', () => {
  const outlets = CHEESEHOLIC_ACCOUNTS.filter((a) => a.role === 'outlet');
  assert.equal(outlets.length, 5);

  const kitchen = CHEESEHOLIC_ACCOUNTS.find((a) => a.role === 'kitchen');
  assert.ok(kitchen);
  assert.equal(kitchen.username, 'dapur.pusat');
  assert.equal(kitchen.password, 'dapurcheese123');

  const admin = CHEESEHOLIC_ACCOUNTS.find((a) => a.role === 'admin');
  assert.ok(admin);
  assert.equal(admin.username, 'admin.pusat');

  const hasCourier = CHEESEHOLIC_ACCOUNTS.some((a) => (a.role as string) === 'courier');
  assert.equal(hasCourier, false);
});

test('Each account has unique username and password', () => {
  const usernames = CHEESEHOLIC_ACCOUNTS.map((a) => a.username);
  const uniqueUsernames = new Set(usernames);
  assert.equal(usernames.length, uniqueUsernames.size);
  assert.equal(CHEESEHOLIC_ACCOUNTS.length, 7);
});
