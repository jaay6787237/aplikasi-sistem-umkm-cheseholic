import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAuthApiResponse,
  performStaffLoginRequest,
} from './staffAuthClient.ts';

test('parseAuthApiResponse handles valid login, 401 credential failure, 500 JSON DB failure, and HTML gateway errors safely', () => {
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
    JSON.stringify({ success: false, code: 'INVALID_CREDENTIALS', error: 'Username atau password salah.' }),
    'application/json'
  );
  assert.equal(wrongCreds.retryable, false);
  assert.equal(wrongCreds.result.success, false);
  assert.equal(wrongCreds.result.code, 'INVALID_CREDENTIALS');
  assert.equal(wrongCreds.result.error, 'Username atau password salah.');

  // Structured 500 JSON error (missing DATABASE_URL or Neon error) must NOT retry or hide details
  const dbMissing = parseAuthApiResponse(
    500,
    JSON.stringify({
      success: false,
      code: 'ENV_DATABASE_URL_MISSING',
      error: 'Koneksi database gagal: Environment variable DATABASE_URL belum terbaca di server Vercel.',
    }),
    'application/json'
  );
  assert.equal(dbMissing.retryable, false);
  assert.equal(dbMissing.result.success, false);
  assert.equal(dbMissing.result.code, 'ENV_DATABASE_URL_MISSING');
  assert.match(dbMissing.result.error || '', /Koneksi database gagal.*DATABASE_URL/);

  // 404 HTML page must fail immediately with specific endpoint hint
  const notFoundHtml = parseAuthApiResponse(404, '<html><body>Not Found</body></html>', 'text/html');
  assert.equal(notFoundHtml.retryable, false);
  assert.equal(notFoundHtml.result.success, false);
  assert.match(notFoundHtml.result.error || '', /HTTP 404/);

  // Proxy 502 HTML page must never throw SyntaxError and should mark retryable with HTTP status detail
  const gatewayHtml = parseAuthApiResponse(502, '<html><body>Bad Gateway</body></html>', 'text/html');
  assert.equal(gatewayHtml.retryable, true);
  assert.equal(gatewayHtml.result.success, false);
  assert.match(gatewayHtml.result.error || '', /HTTP 502/);
});

test('performStaffLoginRequest retries transient network/503 errors and succeeds when server recovers', async () => {
  let calls = 0;
  const result = await performStaffLoginRequest({
    headers: { 'Content-Type': 'application/json' },
    username: ' outlet.kedaton ',
    password: 'Ch#Kdt!7319',
    retryDelaysMs: [0, 0],
    sleepImpl: async () => {},
    fetchImpl: async (input) => {
      assert.equal(input, '/api/auth/login');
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

test('performStaffLoginRequest fails fast on 500 JSON database error and surfaces specific network errors', async () => {
  let dbCalls = 0;
  const dbRes = await performStaffLoginRequest({
    headers: { 'Content-Type': 'application/json' },
    username: 'outlet.kedaton',
    password: 'Ch#Kdt!7319',
    retryDelaysMs: [0, 0],
    sleepImpl: async () => {},
    fetchImpl: async () => {
      dbCalls += 1;
      return {
        status: 500,
        headers: { get: () => 'application/json' },
        text: async () =>
          JSON.stringify({
            success: false,
            code: 'DATABASE_ERROR',
            error: 'Koneksi database gagal: relation "users" does not exist',
          }),
      };
    },
  });

  assert.equal(dbCalls, 1);
  assert.equal(dbRes.success, false);
  assert.equal(dbRes.code, 'DATABASE_ERROR');
  assert.match(dbRes.error || '', /Koneksi database gagal/);

  const netRes = await performStaffLoginRequest({
    headers: { 'Content-Type': 'application/json' },
    username: 'outlet.kedaton',
    password: 'Ch#Kdt!7319',
    maxAttempts: 2,
    retryDelaysMs: [0],
    sleepImpl: async () => {},
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  assert.equal(netRes.success, false);
  assert.equal(netRes.code, 'NETWORK_ERROR');
  assert.match(netRes.error || '', /Failed to fetch/);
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
