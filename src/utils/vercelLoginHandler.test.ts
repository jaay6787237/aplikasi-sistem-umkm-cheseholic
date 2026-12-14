import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  createAuthLoginHandler,
  mapDbRoleToStaffRole,
  type DbUserRow,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../../api/auth/login.ts';

function createMockResponse() {
  const headers: Record<string, string | string[]> = {};
  let statusCode = 200;
  let jsonBody: unknown = null;
  let ended = false;

  const res: ServerlessResponse = {
    setHeader(name: string, value: string | string[]) {
      headers[name.toLowerCase()] = value;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = body;
      ended = true;
    },
    end() {
      ended = true;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getJson: () => jsonBody as Record<string, any>,
    isEnded: () => ended,
  };
}

function makeScryptHash(password: string): string {
  const salt = '0123456789abcdef0123456789abcdef';
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

test('Vercel /api/auth/login handles OPTIONS CORS preflight and rejects non-POST methods', async () => {
  const handler = createAuthLoginHandler({
    getDatabaseUrl: () => 'postgresql://demo:pass@ep-demo.neon.tech/neondb',
    queryUser: async () => [],
  });

  const optMock = createMockResponse();
  await handler(
    {
      method: 'OPTIONS',
      headers: {
        origin: 'https://cheeseholic.vercel.app',
        host: 'cheeseholic.vercel.app',
      },
    } satisfies ServerlessRequest,
    optMock.res
  );
  assert.equal(optMock.getStatus(), 200);
  assert.equal(optMock.isEnded(), true);
  assert.equal(optMock.getHeaders()['access-control-allow-origin'], 'https://cheeseholic.vercel.app');
  assert.match(String(optMock.getHeaders()['access-control-allow-methods']), /POST/);

  const getMock = createMockResponse();
  await handler({ method: 'GET' }, getMock.res);
  assert.equal(getMock.getStatus(), 405);
  assert.equal(getMock.getJson().success, false);
});

test('Vercel /api/auth/login returns HTTP 500 when DATABASE_URL is missing or Neon query fails', async () => {
  const missingEnvHandler = createAuthLoginHandler({
    getDatabaseUrl: () => undefined,
    queryUser: async () => [],
  });

  const missingMock = createMockResponse();
  await missingEnvHandler(
    {
      method: 'POST',
      body: JSON.stringify({ username: 'outlet.kedaton', password: 'secret' }),
    },
    missingMock.res
  );
  assert.equal(missingMock.getStatus(), 500);
  assert.equal(missingMock.getJson().code, 'ENV_DATABASE_URL_MISSING');
  assert.match(missingMock.getJson().error, /DATABASE_URL/);

  const dbFailHandler = createAuthLoginHandler({
    getDatabaseUrl: () => 'postgresql://demo:pass@ep-demo.neon.tech/neondb',
    queryUser: async () => {
      throw new Error('relation "users" does not exist');
    },
  });

  const failMock = createMockResponse();
  await dbFailHandler(
    {
      method: 'POST',
      body: { username: 'outlet.kedaton', password: 'secret' },
    },
    failMock.res
  );
  assert.equal(failMock.getStatus(), 500);
  assert.equal(failMock.getJson().code, 'DATABASE_ERROR');
  assert.match(failMock.getJson().error, /Koneksi database gagal/);
});

test('Vercel /api/auth/login verifies outlet, dapur, and pusat accounts against Neon users rows and returns 200 or 401', async () => {
  const usersDb: DbUserRow[] = [
    {
      id: 1,
      username: 'outlet.kedaton',
      name: 'Outlet Kedaton',
      password_hash: makeScryptHash('Ch#Kdt!7319'),
      role: 'outlet',
      outlet_id: 'kedaton',
      badge_color: 'bg-emerald-600 text-white',
    },
    {
      id: 2,
      username: 'dapur.pusat',
      name: 'Pusat Produksi',
      password_hash: makeScryptHash('Ch#Dapur!8492'),
      role: 'dapur',
      outlet_id: null,
      badge_color: 'bg-amber-600 text-white',
    },
    {
      id: 3,
      username: 'admin.pusat',
      name: 'Admin Pusat',
      password_hash: makeScryptHash('Ch#Adm!3075'),
      role: 'pusat',
      outlet_id: null,
      badge_color: 'bg-[#311309] text-[#FFC700]',
    },
  ];

  const handler = createAuthLoginHandler({
    getDatabaseUrl: () => 'postgresql://demo:pass@ep-demo.neon.tech/neondb',
    queryUser: async (_url, identifier) =>
      usersDb.filter((u) => u.username?.toLowerCase() === identifier),
  });

  const expectedPairs: Array<[string, string, 'outlet' | 'kitchen' | 'admin']> = [
    ['outlet.kedaton', 'Ch#Kdt!7319', 'outlet'],
    ['dapur.pusat', 'Ch#Dapur!8492', 'kitchen'],
    ['admin.pusat', 'Ch#Adm!3075', 'admin'],
  ];

  for (const [username, password, expectedRole] of expectedPairs) {
    const okMock = createMockResponse();
    await handler(
      {
        method: 'POST',
        body: { username, password },
      },
      okMock.res
    );
    assert.equal(okMock.getStatus(), 200);
    assert.equal(okMock.getJson().success, true);
    assert.ok(typeof okMock.getJson().token === 'string' && okMock.getJson().token.includes('.'));
    assert.equal(okMock.getJson().user.role, expectedRole);
  }

  const wrongPassMock = createMockResponse();
  await handler(
    {
      method: 'POST',
      body: { username: 'outlet.kedaton', password: 'wrong-password' },
    },
    wrongPassMock.res
  );
  assert.equal(wrongPassMock.getStatus(), 401);
  assert.equal(wrongPassMock.getJson().code, 'INVALID_CREDENTIALS');
});

test('mapDbRoleToStaffRole supports both short and verbose PostgreSQL role labels', () => {
  assert.equal(mapDbRoleToStaffRole('outlet'), 'outlet');
  assert.equal(mapDbRoleToStaffRole('pegawai_outlet'), 'outlet');
  assert.equal(mapDbRoleToStaffRole('dapur'), 'kitchen');
  assert.equal(mapDbRoleToStaffRole('dapur_pusat'), 'kitchen');
  assert.equal(mapDbRoleToStaffRole('pusat'), 'admin');
  assert.equal(mapDbRoleToStaffRole('admin_pusat'), 'admin');
});
