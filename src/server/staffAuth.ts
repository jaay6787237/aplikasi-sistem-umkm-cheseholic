import crypto from 'crypto';
import { type Request, type Response, type NextFunction } from 'express';
import { matchesBranch, normalizeBranchId } from '../utils/branchFilter.ts';

export type StaffRole = 'outlet' | 'kitchen' | 'admin';

export interface StaffAccountRecord {
  id: string;
  dbUserId?: number;
  username: string;
  name: string;
  role: StaffRole;
  outletId?: string;
  badgeColor: string;
  locationDesc: string;
  envPasswordKey: string;
  passwordHash: string;
}

export interface StaffTokenPayload {
  sub: string;
  dbUserId?: number;
  username: string;
  name: string;
  role: StaffRole;
  outletId?: string;
  badgeColor: string;
  exp: number;
}

export interface StaffAuthenticatedRequest extends Request {
  staff?: StaffTokenPayload;
}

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

export function mapDbRoleToStaffRole(dbRole: string | null | undefined): StaffRole {
  const clean = (dbRole || '').trim().toLowerCase();
  if (clean === 'admin_pusat' || clean === 'admin') return 'admin';
  if (clean === 'dapur_pusat' || clean === 'kitchen') return 'kitchen';
  return 'outlet';
}

// Scrypt salted hashes (`salt:hash`); every outlet branch, central kitchen, and admin has a unique password.
// Any password can also be overridden cleanly via server-side environment variables (`PASS_*`).
export const STAFF_ACCOUNTS: StaffAccountRecord[] = [
  {
    id: 'acc-kitchen',
    username: 'dapur.pusat',
    name: 'Pusat Produksi (Dapur Utama)',
    role: 'kitchen',
    badgeColor: 'bg-amber-600 text-white',
    locationDesc: 'Dapur Utama Baking & Pengiriman Batch via Driver Online',
    envPasswordKey: 'PASS_DAPUR_PUSAT',
    passwordHash:
      'c7ebd8451d9afe3372ceb585b9280276:e37a4ae1a3d6353685e664035d27e1b084792c7978cbf801b6e850fafe89f6dafd3f209f81b609ac61f6569f835fc4c3e0b3750c3cd80fa3e4febc8aedeac8a3',
  },
  {
    id: 'acc-kedaton',
    username: 'outlet.kedaton',
    name: 'Outlet Kedaton',
    role: 'outlet',
    outletId: 'kedaton',
    badgeColor: 'bg-emerald-600 text-white',
    locationDesc: 'Seberang Eiger / Bebek H.Slamet, Jl. ZA. Pagar Alam',
    envPasswordKey: 'PASS_OUTLET_KEDATON',
    passwordHash:
      'b90deb5f77f955bfa9691116c15b72cb:f6957ca3382da2e0c5bbecc01c41114389e503a5616f4cbda41dc6708a4c9c021eb9b6599c17d549e8bd1a727d2c5ba1d3982b076a57eb0793da94c35de439ae',
  },
  {
    id: 'acc-pahoman',
    username: 'outlet.pahoman',
    name: 'Outlet Pahoman',
    role: 'outlet',
    outletId: 'pahoman',
    badgeColor: 'bg-[#311309] text-white',
    locationDesc: 'Depan Kolam Renang / Stadion Pahoman, Jl. Way Lubuk',
    envPasswordKey: 'PASS_OUTLET_PAHOMAN',
    passwordHash:
      'ea3445d7a692de3e1c9f133dec088b6c:5a688df265aef3889da82209a6318e892fc4a76d000544ff31d83c750b610d1587307ac7ad69224434f8ac31b586cb77a3f3563019903a4dce16ed65b637af4f',
  },
  {
    id: 'acc-uin',
    username: 'outlet.uin',
    name: 'Outlet UIN Sukarame',
    role: 'outlet',
    outletId: 'uin-sukarame',
    badgeColor: 'bg-purple-600 text-white',
    locationDesc: 'Seberang Geprek Masboy Vol.6, Jl. Endro Suratmin',
    envPasswordKey: 'PASS_OUTLET_UIN',
    passwordHash:
      'e4844ce68947d4400b3497fb110cd77e:cc6ef5303973209c9b5ecff8da98e982c2528cb3d41394ba52f94699c80ae305438d25005787ebbdca12c8278afa84351c9e1f7b9b958c79c1a3b6940075aa6b',
  },
  {
    id: 'acc-korpri',
    username: 'outlet.korpri',
    name: 'Outlet Korpri',
    role: 'outlet',
    outletId: 'korpri',
    badgeColor: 'bg-blue-600 text-white',
    locationDesc: 'Samping Tiara Parfum, Jl. Ryacudu, Korpri',
    envPasswordKey: 'PASS_OUTLET_KORPRI',
    passwordHash:
      '851cfe19466182936ca11eb4a011308f:953bfb8e58690f07ab3a0716faa67bb3cb93bf4e96c45967be952f1b0b7de26e95a51ed1f9a2da962766218b846d0faf83f9ffb1fff857d54b293f87f978c28e',
  },
  {
    id: 'acc-navara',
    username: 'outlet.navara',
    name: 'Outlet Navara',
    role: 'outlet',
    outletId: 'navara',
    badgeColor: 'bg-[#311309] text-white',
    locationDesc: 'Navara Foodpark / Navara Citypark',
    envPasswordKey: 'PASS_OUTLET_NAVARA',
    passwordHash:
      '3c8a35394569bfb8c7f1cc49761b8b2d:38f1db89e61ffa321af142fd4f0c8190cfcbbc554610dbd056068b5ba5ac9395a27b57511441e3521be43307b4e74a05cb0deaa4132737ed0a9b339784cc2315',
  },
  {
    id: 'acc-admin',
    username: 'admin.pusat',
    name: 'Admin Pusat & Management',
    role: 'admin',
    badgeColor: 'bg-[#311309] text-[#FFC700]',
    locationDesc: 'Monitoring Terpusat Seluruh Cabang & Laporan Bulanan',
    envPasswordKey: 'PASS_ADMIN_PUSAT',
    passwordHash:
      '1d164fbae397c5fb1c0743353f408d6a:4f1ce91e70cd71005ab3d3de476e35e9ad584016e540c8f2cbbc751662d08a5f224fbb2b0c3717973bc2cd36d61c36b6d60264917146df72a348957d13b40a3a',
  },
];

export function constantTimeMatchStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyPasswordAgainstHash(password: string, storedHash: string): boolean {
  const [salt, hexKey] = storedHash.split(':');
  if (!salt || !hexKey) return false;
  const expected = Buffer.from(hexKey, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function authenticateStaffCredentials(
  rawUsername: string,
  rawPassword: string
): StaffAccountRecord | null {
  const username = rawUsername.trim().toLowerCase();
  if (!username || !rawPassword) return null;

  const account = STAFF_ACCOUNTS.find((acc) => acc.username.toLowerCase() === username);
  if (!account) return null;

  const envOverride = process.env[account.envPasswordKey]?.trim();
  if (envOverride) {
    return constantTimeMatchStrings(rawPassword, envOverride) ? account : null;
  }

  return verifyPasswordAgainstHash(rawPassword, account.passwordHash) ? account : null;
}

export function issueStaffToken(account: StaffAccountRecord, ttlSeconds = 12 * 60 * 60): string {
  const payload: StaffTokenPayload = {
    sub: account.id,
    dbUserId: account.dbUserId,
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

export function verifyStaffToken(token: string): StaffTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StaffTokenPayload;
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function extractBearerStaffToken(req: Request): StaffTokenPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;
  return verifyStaffToken(rawToken);
}

export function requireStaffAuth(
  req: StaffAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const staff = extractBearerStaffToken(req);
  if (!staff) {
    res.status(401).json({
      success: false,
      error: 'Sesi staf tidak valid atau telah berakhir. Silakan login terlebih dahulu.',
    });
    return;
  }
  req.staff = staff;
  next();
}

export function canStaffAccessBranch(
  staff: StaffTokenPayload,
  targetOutletId?: string
): boolean {
  if (staff.role === 'kitchen' || staff.role === 'admin') return true;
  if (!staff.outletId || !targetOutletId) return false;
  return matchesBranch(normalizeBranchId(staff.outletId), normalizeBranchId(targetOutletId));
}
