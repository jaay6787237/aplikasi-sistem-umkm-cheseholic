/**
 * Vercel Serverless Function: /api/auth/login
 * Uses @neondatabase/serverless (neon HTTP driver) and process.env.DATABASE_URL
 * to verify staff login (outlet, dapur, pusat) directly against the Neon PostgreSQL `users` table.
 */

import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';

export interface StaffUserInfo {
  username: string;
  name: string;
  role: 'outlet' | 'kitchen' | 'admin';
  outletId?: string;
  badgeColor: string;
  loggedInAt: string;
}

interface StaffTokenPayload {
  sub: string;
  dbUserId?: number;
  username: string;
  name: string;
  role: 'outlet' | 'kitchen' | 'admin';
  outletId?: string;
  badgeColor: string;
  exp: number;
}

export interface DbUserRow {
  id: number;
  uid?: string | null;
  email?: string | null;
  username?: string | null;
  name?: string | null;
  password_hash?: string | null;
  role?: string | null;
  outlet_id?: string | null;
  badge_color?: string | null;
}

export interface ServerlessRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ServerlessResponse {
  setHeader(name: string, value: string | string[]): void;
  status(code: number): ServerlessResponse;
  json(body: unknown): void;
  end(body?: string): void;
}

export type NeonQueryRunner = (
  databaseUrl: string,
  identifier: string
) => Promise<DbUserRow[]>;

declare global {
  var _cheeseholicSharedSessionSecret: string | undefined;
}

function getSessionSecret(): string {
  const configured =
    process.env.STAFF_SESSION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (configured) return configured;

  const dbSeed = process.env.DATABASE_URL?.trim();
  if (dbSeed) {
    return crypto
      .createHmac('sha256', 'cheeseholic-staff-session-v1')
      .update(dbSeed)
      .digest('hex');
  }

  if (!global._cheeseholicSharedSessionSecret) {
    global._cheeseholicSharedSessionSecret = crypto
      .createHash('sha256')
      .update('cheeseholic-local-fallback-secret-bdl-2026')
      .digest('hex');
  }
  return global._cheeseholicSharedSessionSecret;
}

export function mapDbRoleToStaffRole(
  dbRole: string | null | undefined
): 'outlet' | 'kitchen' | 'admin' {
  const clean = (dbRole || '').trim().toLowerCase();
  if (
    clean === 'admin_pusat' ||
    clean === 'pusat' ||
    clean === 'admin' ||
    clean === 'management'
  ) {
    return 'admin';
  }
  if (
    clean === 'dapur_pusat' ||
    clean === 'dapur' ||
    clean === 'kitchen' ||
    clean === 'produksi'
  ) {
    return 'kitchen';
  }
  return 'outlet';
}

function getDefaultBadgeColor(role: 'outlet' | 'kitchen' | 'admin'): string {
  if (role === 'admin') return 'bg-[#311309] text-[#FFC700]';
  if (role === 'kitchen') return 'bg-amber-600 text-white';
  return 'bg-emerald-600 text-white';
}

export function verifyPasswordAgainstHash(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, hexKey] = storedHash.split(':');
  if (!salt || !hexKey) return false;
  try {
    const expected = Buffer.from(hexKey, 'hex');
    if (expected.length === 0) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

function issueStaffToken(
  account: {
    id: string | number;
    username: string;
    name: string;
    role: 'outlet' | 'kitchen' | 'admin';
    outletId?: string;
    badgeColor: string;
  },
  ttlSeconds = 12 * 60 * 60
): string {
  const payload: StaffTokenPayload = {
    sub: String(account.id),
    dbUserId: typeof account.id === 'number' ? account.id : undefined,
    username: account.username,
    name: account.name,
    role: account.role,
    outletId: account.outletId,
    badgeColor: account.badgeColor,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function readHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0];
  return direct;
}

function isAllowedCorsOrigin(origin: string, hostHeader?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (hostHeader && parsed.host === hostHeader) return true;
    if (parsed.hostname.endsWith('.vercel.app')) return true;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    return false;
  } catch {
    return false;
  }
}

function applyCorsHeaders(req: ServerlessRequest, res: ServerlessResponse): void {
  const origin = readHeader(req.headers, 'origin');
  const host = readHeader(req.headers, 'x-forwarded-host') || readHeader(req.headers, 'host');

  if (origin && isAllowedCorsOrigin(origin, host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, x-api-key'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
}

function parseJsonBody(rawBody: unknown): { ok: true; data: Record<string, unknown> } | { ok: false } {
  if (rawBody === undefined || rawBody === null || rawBody === '') {
    return { ok: true, data: {} };
  }
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ok: true, data: parsed as Record<string, unknown> };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  }
  if (Buffer.isBuffer(rawBody)) {
    try {
      const parsed = JSON.parse(rawBody.toString('utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ok: true, data: parsed as Record<string, unknown> };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  }
  if (typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return { ok: true, data: rawBody as Record<string, unknown> };
  }
  return { ok: false };
}

async function defaultQueryUserFromNeon(
  databaseUrl: string,
  cleanIdentifier: string
): Promise<DbUserRow[]> {
  const sql = neon(databaseUrl);
  const rows = (await sql`
    SELECT id, uid, email, username, name, password_hash, role, outlet_id, badge_color
    FROM users
    WHERE LOWER(username) = ${cleanIdentifier} OR LOWER(email) = ${cleanIdentifier}
    LIMIT 1
  `) as DbUserRow[];
  return rows;
}

export interface AuthHandlerDependencies {
  queryUser?: NeonQueryRunner;
  getDatabaseUrl?: () => string | undefined;
}

export function createAuthLoginHandler(deps: AuthHandlerDependencies = {}) {
  const queryUser = deps.queryUser ?? defaultQueryUserFromNeon;
  const getDatabaseUrl = deps.getDatabaseUrl ?? (() => process.env.DATABASE_URL?.trim());

  return async function handler(req: ServerlessRequest, res: ServerlessResponse) {
    applyCorsHeaders(req, res);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    const method = (req.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.status(200).end();
      return;
    }

    if (method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS');
      return res.status(405).json({
        success: false,
        code: 'METHOD_NOT_ALLOWED',
        error: `Method ${method} tidak diizinkan. Gunakan POST /api/auth/login.`,
      });
    }

    const parsedBody = parseJsonBody(req.body);
    if (!parsedBody.ok) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_JSON_BODY',
        error: 'Format body JSON tidak valid.',
      });
    }

    const username = parsedBody.data.username;
    const password = parsedBody.data.password;

    if (
      typeof username !== 'string' ||
      !username.trim() ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Username dan password wajib diisi.',
      });
    }

    const cleanIdentifier = username.trim().toLowerCase();
    const databaseUrl = getDatabaseUrl();

    if (!databaseUrl) {
      console.error(
        '[Auth API] Koneksi database gagal: process.env.DATABASE_URL kosong atau belum dikonfigurasi di Vercel.'
      );
      return res.status(500).json({
        success: false,
        code: 'ENV_DATABASE_URL_MISSING',
        error:
          'Koneksi database gagal: Environment variable DATABASE_URL belum terbaca di server Vercel.',
      });
    }

    let rows: DbUserRow[];
    try {
      rows = await queryUser(databaseUrl, cleanIdentifier);
    } catch (err: unknown) {
      const technicalDetail = err instanceof Error ? err.message : String(err);
      console.error('[Auth API] Neon PostgreSQL query error:', technicalDetail, err);
      return res.status(500).json({
        success: false,
        code: 'DATABASE_ERROR',
        error: `Koneksi database gagal: ${technicalDetail}`,
      });
    }

    const dbAccount = rows[0];
    if (!dbAccount) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Username atau password salah. Akun tidak terdaftar di database.',
      });
    }

    const isValidPassword = verifyPasswordAgainstHash(
      password,
      String(dbAccount.password_hash || '')
    );

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Username atau password salah. Periksa kembali kata sandi Anda.',
      });
    }

    const staffRole = mapDbRoleToStaffRole(dbAccount.role);
    const resolvedUsername = dbAccount.username || dbAccount.email || cleanIdentifier;
    const resolvedName = dbAccount.name || resolvedUsername;
    const resolvedBadge = dbAccount.badge_color || getDefaultBadgeColor(staffRole);
    const resolvedOutletId = dbAccount.outlet_id || undefined;

    const token = issueStaffToken({
      id: dbAccount.id ?? dbAccount.uid ?? resolvedUsername,
      username: resolvedUsername,
      name: resolvedName,
      role: staffRole,
      outletId: resolvedOutletId,
      badgeColor: resolvedBadge,
    });

    const now = new Date();
    const loggedInAt = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} WIB`;

    const userResponse: StaffUserInfo = {
      username: resolvedUsername,
      name: resolvedName,
      role: staffRole,
      outletId: resolvedOutletId,
      badgeColor: resolvedBadge,
      loggedInAt,
    };

    return res.status(200).json({
      success: true,
      token,
      user: userResponse,
    });
  };
}

export default createAuthLoginHandler();
