import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './config.js';

// node-postgres pool settings. TLS settings come from the URL itself
// (`sslmode=verify-full&sslrootcert=…`), which the Prisma CLI also understands.
export function poolConfig(env = config) {
  const pool = { connectionString: env.DATABASE_URL };
  if (env.DATABASE_POOL_MAX) pool.max = env.DATABASE_POOL_MAX;
  return pool;
}

// One client (and one connection pool) per process.
export const prisma = new PrismaClient({
  adapter: new PrismaPg(poolConfig()),
});
