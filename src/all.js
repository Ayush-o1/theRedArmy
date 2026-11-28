// Single-container entry point: `npm run start:all`.
//
// For hosts that give you one process per service (for example a free web
// service with no separate background-worker service). It applies pending
// migrations, then runs the API and one worker as two child processes, the
// same two processes `npm start` and `npm run worker` run separately.
//
// If either child exits, the other is stopped and this process exits non-zero,
// so the platform restarts the container instead of leaving half the system
// running. Jobs survive the restart: they live in Postgres, and leased jobs of
// a stopped worker are reclaimed by the reaper.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath;

function log(msg) {
  console.log(JSON.stringify({ level: 30, time: Date.now(), msg: `start-all: ${msg}` }));
}

// `prisma migrate deploy` only applies committed migrations and takes an
// advisory lock, so it is safe to run on every start, even with two instances.
log('applying database migrations');
const migrate = spawnSync(
  node,
  [path.join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
  {
    cwd: root,
    stdio: 'inherit',
  },
);
if (migrate.status !== 0) {
  log(`migrations failed (exit ${migrate.status ?? migrate.signal}); not starting`);
  process.exit(1);
}

const children = new Map();
let stopping = false;

function stopAll(signal) {
  for (const child of children.values()) child.kill(signal);
  // Both children shut down gracefully on SIGTERM; do not wait forever.
  setTimeout(() => process.exit(1), 20_000).unref();
}

function start(name, script) {
  const child = spawn(node, [path.join(root, script)], { cwd: root, stdio: 'inherit' });
  children.set(name, child);
  child.on('exit', (code, signal) => {
    children.delete(name);
    if (!stopping) {
      log(`${name} exited unexpectedly (${code ?? signal}); stopping`);
      stopping = true;
      process.exitCode = 1;
      stopAll('SIGTERM');
    }
    if (children.size === 0) process.exit(process.exitCode ?? 0);
  });
}

start('api', 'src/server.js');
start('worker', 'src/worker.js');
log('api and worker started');

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    log(`received ${signal}; stopping api and worker`);
    stopAll(signal);
  });
}
