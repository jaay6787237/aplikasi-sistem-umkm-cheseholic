import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAuthApiResponse,
  performStaffLoginRequest,
} from './staffAuthClient.ts';

test('parseAuthApiResponse handles valid login, 401 credential failure, and HTML gateway errors safely', () => {
  const ok = parseAuthApiResponse(
    200,
    JSON.stringify({
      success: true,
      token: 'tok.sig',
      user: {
        username: 'outlet.kedaton',
        name: 'Outlet Kedaton',
        role: 'outlet',
        outletId: 'kedaton',
        badgeColor: 'bg-emerald-600 text-white',
        loggedInAt: '08:00 WIB',
      },
    }),
    'application/json'
  );
  assert.equal(ok.retryable, false);
  assert.equal(ok.result.success, true);
  assert.equal(ok.result.token, 'tok.sig');
  assert.equal(ok.result.user?.username, 'outlet.kedaton');

  const wrongCreds = parseAuthApiResponse(
    401,
    JSON.stringify({ success: false, error: 'Username atau password tidak valid.' }),
    'application/json'
  );
  assert.equal(wrongCreds.retryable, false);
  assert.equal(wrongCreds.result.success, false);
  assert.equal(wrongCreds.result.error, 'Username atau password tidak valid.');

  // Proxy 502 HTML page must never throw SyntaxError and should mark retryable
  const gatewayHtml = parseAuthApiResponse(502, '<html><body>Bad Gateway</body></html>', 'text/html');
  assert.equal(gatewayHtml.retryable, true);
  assert.equal(gatewayHtml.result.success, false);
  assert.equal(gatewayHtml.result.error, 'Tidak dapat menghubungi server autentikasi. Coba lagi sesaat.');
});

test('performStaffLoginRequest retries transient network/502 errors and succeeds when server recovers', async () => {
  let calls = 0;
  const result = await performStaffLoginRequest({
    headers: { 'Content-Type': 'application/json' },
    username: ' outlet.kedaton ',
    password: 'Ch#Kdt!7319',
    retryDelaysMs: [0, 0],
    sleepImpl: async () => {},
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('ECONNRESET');
      }
      if (calls === 2) {
        return {
          status: 503,
          headers: { get: () => 'text/html' },
          text: async () => '<html>Service Starting</html>',
        };
      }
      return {
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () =>
          JSON.stringify({
            success: true,
            token: 'abc.def',
            user: {
              username: 'outlet.kedaton',
              name: 'Outlet Kedaton',
              role: 'outlet',
              outletId: 'kedaton',
              badgeColor: 'bg-emerald-600 text-white',
              loggedInAt: '08:00 WIB',
            },
          }),
      };
    },
  });

  assert.equal(calls, 3);
  assert.equal(result.success, true);
  assert.equal(result.token, 'abc.def');
  assert.equal(result.user?.username, 'outlet.kedaton');
});

test('performStaffLoginRequest does not retry on 401 invalid credentials', async () => {
  let calls = 0;
  const result = await performStaffLoginRequest({
    headers: { 'Content-Type': 'application/json' },
    username: 'outlet.kedaton',
    password: 'wrong',
    retryDelaysMs: [0, 0],
    sleepImpl: async () => {},
    fetchImpl: async () => {
      calls += 1;
      return {
        status: 401,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ success: false, error: 'Password salah.' }),
      };
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.success, false);
  assert.equal(result.error, 'Password salah.');
});
