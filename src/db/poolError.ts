const EXPECTED_IDLE_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ECONNABORTED',
  '57P01',
  '57P02',
  '57P03',
  '08001',
  '08006',
]);

const EXPECTED_IDLE_MESSAGE_RE =
  /Connection terminated unexpectedly|terminating connection due to administrator command|socket hang up|Connection ended unexpectedly/i;

/**
 * Returns true when an error emitted on an idle node-postgres pool client is
 * a normal remote idle-connection teardown (e.g. Neon scale-to-zero, PgBouncer,
 * or Cloud SQL idle timeout). `pg.Pool` automatically evicts the dead idle client
 * and provisions a fresh one on the next query.
 */
export function isExpectedIdlePoolError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; message?: unknown };
  if (typeof candidate.code === 'string' && EXPECTED_IDLE_CODES.has(candidate.code)) {
    return true;
  }
  if (typeof candidate.message === 'string' && EXPECTED_IDLE_MESSAGE_RE.test(candidate.message)) {
    return true;
  }
  return false;
}
