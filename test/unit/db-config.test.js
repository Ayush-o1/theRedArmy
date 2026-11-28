import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { poolConfig, prisma } from '../../src/db.js';

after(() => prisma.$disconnect());

test('db: without DATABASE_POOL_MAX the URL is passed through unchanged', () => {
  const url = 'postgresql://u:p@localhost:5432/db?sslmode=verify-full&sslrootcert=/app/ca.crt';
  assert.deepEqual(poolConfig({ DATABASE_URL: url }), { connectionString: url });
});

test('db: DATABASE_POOL_MAX sets the pool size', () => {
  assert.equal(poolConfig({ DATABASE_URL: 'postgresql://u:p@h/db', DATABASE_POOL_MAX: 4 }).max, 4);
});
