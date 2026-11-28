// Creates a local demo account whose project shows a real regression.
//
// The project data (Monsoon Market, a v1 -> v2 prompt change that regresses)
// lives in public/js/example-project.js; see the story there.
//
// It queues two runs (v1, then v2 with v1 as its baseline). Start the worker
// (`npm run worker`) and they will execute.
//
// Usage: npm run db:seed    (safe to re-run: it replaces the demo account)
//
// The credentials below are for local development only. Never run this
// seed against a deployment that other people can reach.
import { prisma } from '../src/db.js';
import { redis } from '../src/redis.js';
import { hashPassword } from '../src/lib/crypto.js';
import { createRun } from '../src/modules/runs/runs.service.js';
// The example data is shared with the app's "Create the example project" button.
import {
  EXAMPLE_PROJECT,
  EXAMPLE_PROMPT,
  EXAMPLE_PROVIDER,
  EXAMPLE_SUITE,
} from '../public/js/example-project.js';

// .test is a reserved top-level domain (RFC 2606), so this address can never
// deliver mail to a real person.
const DEMO_EMAIL = 'aarav.mehta@theredarmy.test';
const DEMO_PASSWORD = 'theRedArmy-demo';
const DEMO_NAME = 'Aarav Mehta';

async function main() {
  // Remove a previous demo account. Runs go first because they RESTRICT the
  // deletion of the prompt versions they used (run history must stay valid).
  await prisma.run.deleteMany({ where: { project: { owner: { email: DEMO_EMAIL } } } });
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });

  const user = await prisma.user.create({
    data: { email: DEMO_EMAIL, name: DEMO_NAME, passwordHash: await hashPassword(DEMO_PASSWORD) },
  });
  const project = await prisma.project.create({ data: { ownerId: user.id, ...EXAMPLE_PROJECT } });
  const provider = await prisma.providerConfig.create({
    data: { projectId: project.id, ...EXAMPLE_PROVIDER },
  });

  const prompt = await prisma.prompt.create({
    data: {
      projectId: project.id,
      name: EXAMPLE_PROMPT.name,
      description: EXAMPLE_PROMPT.description,
      latestVersion: EXAMPLE_PROMPT.versions.length,
      versions: { create: EXAMPLE_PROMPT.versions.map((v, i) => ({ version: i + 1, ...v })) },
    },
    include: { versions: { orderBy: { version: 'asc' } } },
  });

  const suite = await prisma.suite.create({
    data: {
      projectId: project.id,
      name: EXAMPLE_SUITE.name,
      description: EXAMPLE_SUITE.description,
      cases: { create: EXAMPLE_SUITE.cases },
    },
  });

  const { run: v1Run } = await createRun(project.id, {
    promptVersionId: prompt.versions[0].id,
    suiteId: suite.id,
    providerConfigId: provider.id,
    useCache: true,
  });
  await createRun(project.id, {
    promptVersionId: prompt.versions[1].id,
    suiteId: suite.id,
    providerConfigId: provider.id,
    baselineRunId: v1Run.id,
    useCache: true,
  });

  console.log(`Seeded "${project.name}" with ${EXAMPLE_SUITE.cases.length} test cases and 2 queued runs.`);
  console.log(`Log in as ${DEMO_EMAIL} / ${DEMO_PASSWORD} (local development only).`);
  console.log('Start the worker (npm run worker) to execute the runs.');
}

try {
  await main();
} finally {
  await prisma.$disconnect();
  await redis.quit();
}
