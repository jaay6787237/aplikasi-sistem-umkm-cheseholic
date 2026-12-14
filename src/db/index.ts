import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { isExpectedIdlePoolError } from './poolError.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      (process.env.SQL_HOST &&
        process.env.SQL_USER &&
        process.env.SQL_DB_NAME)
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const sqlHost = process.env.SQL_HOST?.trim();
    const isTcpHost = Boolean(sqlHost && !sqlHost.startsWith('/'));
    const disableSsl = Boolean(databaseUrl && databaseUrl.includes('sslmode=disable'));

    const config: PoolConfig = databaseUrl
      ? {
          connectionString: databaseUrl,
          max: 10,
          idleTimeoutMillis: 15000,
          connectionTimeoutMillis: 15000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10000,
          allowExitOnIdle: true,
          ssl: disableSsl ? false : { rejectUnauthorized: false },
        }
      : {
          host: sqlHost,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          max: 10,
          idleTimeoutMillis: 15000,
          connectionTimeoutMillis: 15000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10000,
          allowExitOnIdle: true,
          ssl: isTcpHost ? { rejectUnauthorized: false } : false,
        };

    global._postgresPool = new Pool(config);

    global._postgresPool.on('error', (err) => {
      if (isExpectedIdlePoolError(err)) {
        return;
      }
      console.error('Unexpected SQL pool error:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    const active = global._postgresPool;
    global._postgresPool = undefined;
    await active.end().catch(() => {});
  }
}
