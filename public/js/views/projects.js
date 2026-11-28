import { get, post } from '../api.js';
import { formValues, h, mount } from '../dom.js';
import { appShell } from '../layout.js';
import { announce, asyncForm, errorAlert, field, loading, pageHead, statusBadge } from '../components.js';
import { EXAMPLE_PROJECT, EXAMPLE_PROMPT, EXAMPLE_PROVIDER, EXAMPLE_SUITE } from '../example-project.js';
import { timeAgo } from '../format.js';
import { navigate } from '../router.js';
import { loadInto } from './common.js';

function createForm() {
  return asyncForm({
    submitLabel: 'Create project',
    children: h(
      'div',
      { class: 'row' },
      field(
        'Project name',
        h('input', { name: 'name', required: true, maxlength: 80, placeholder: 'Support assistant' }),
      ),
      field('Description', h('input', { name: 'description', maxlength: 500, placeholder: 'Optional' })),
    ),
    onSubmit: async (form) => {
      const { project } = await post('/projects', formValues(form));
      navigate(`/p/${project.id}/runs`);
    },
  });
}

function projectTable(projects) {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      null,
      h('caption', { class: 'sr-only' }, 'Your projects'),
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          h('th', null, 'Project'),
          h('th', { class: 'num' }, 'Prompts'),
          h('th', { class: 'num' }, 'Suites'),
          h('th', { class: 'num' }, 'Runs'),
          h('th', null, 'Last run'),
        ),
      ),
      h(
        'tbody',
        null,
        projects.map((p) =>
          h(
            'tr',
            { class: 'clickable', onclick: () => navigate(`/p/${p.id}/runs`) },
            h(
              'td',
              null,
              h('a', { href: `#/p/${p.id}/runs` }, p.name),
              p.description ? h('div', { class: 'muted small' }, p.description) : null,
            ),
            h('td', { class: 'num' }, p.counts.prompts),
            h('td', { class: 'num' }, p.counts.suites),
            h('td', { class: 'num' }, p.counts.runs),
            h(
              'td',
              null,
              p.lastRun
                ? [
                    statusBadge(p.lastRun.status),
                    ' ',
                    h('span', { class: 'muted small' }, timeAgo(p.lastRun.createdAt)),
                  ]
                : h('span', { class: 'faint' }, 'Never'),
            ),
          ),
        ),
      ),
    ),
  );
}

// Builds the Monsoon Market example through the same public API a user
// would call, so the result is ordinary data the user owns, can run, edit and
// delete. Starts v1, then v2 with v1 as its baseline: the comparison shows a
// real regression once the worker has run both.
async function createExampleProject(progress) {
  let project;
  for (let n = 1; !project; n++) {
    const name = n === 1 ? EXAMPLE_PROJECT.name : `${EXAMPLE_PROJECT.name} (${n})`;
    try {
      ({ project } = await post('/projects', { ...EXAMPLE_PROJECT, name }));
    } catch (err) {
      if (err.status !== 409 || n >= 9) throw err;
    }
  }
  const base = `/projects/${project.id}`;
  progress('Adding the simulated provider…');
  const { provider } = await post(`${base}/providers`, EXAMPLE_PROVIDER);
  progress('Creating prompt versions v1 and v2…');
  const [first, ...rest] = EXAMPLE_PROMPT.versions;
  const { prompt } = await post(`${base}/prompts`, {
    name: EXAMPLE_PROMPT.name,
    description: EXAMPLE_PROMPT.description,
    version: first,
  });
  const versionIds = [prompt.versions[0].id];
  for (const v of rest) versionIds.push((await post(`${base}/prompts/${prompt.id}/versions`, v)).version.id);
  progress('Creating the test suite…');
  const { suite } = await post(`${base}/suites`, EXAMPLE_SUITE);
  progress('Starting runs for v1 and v2…');
  const runBody = { suiteId: suite.id, providerConfigId: provider.id, useCache: true };
  const { run: v1 } = await post(`${base}/runs`, { ...runBody, promptVersionId: versionIds[0] });
  await post(`${base}/runs`, { ...runBody, promptVersionId: versionIds[1], baselineRunId: v1.id });
  return project;
}

function exampleSection() {
  // Visible step-by-step progress. Assistive technology gets one message at
  // the start and one at the end through the page's announcer, rather than
  // every intermediate step.
  const status = h('p', { class: 'muted small' });
  const errorSlot = h('div');
  const button = h('button', { type: 'button', class: 'primary' }, 'Create the example project');
  button.addEventListener('click', async () => {
    button.disabled = true;
    errorSlot.replaceChildren();
    announce('Creating the example project. This takes a few seconds.');
    try {
      const project = await createExampleProject((text) => (status.textContent = text));
      announce('Example project created. Its two runs have started.');
      navigate(`/p/${project.id}/runs`);
    } catch (err) {
      status.textContent = '';
      errorSlot.replaceChildren(errorAlert(err));
      button.disabled = false;
    }
  });
  return h(
    'section',
    { class: 'block', 'aria-labelledby': 'example-title' },
    h('header', null, h('h2', { id: 'example-title' }, 'Start from an example')),
    h(
      'div',
      { class: 'panel panel-body example' },
      h(
        'p',
        null,
        'A support-reply prompt for a fictional store, with 8 test cases. Version 2 drops the order number to save tokens, and theRedArmy catches the 7 cases that break. ',
        'It uses the built-in simulator, so it needs no API key and costs nothing.',
      ),
      h('div', { class: 'actions' }, button),
      status,
      errorSlot,
    ),
  );
}

export async function projectsView() {
  const main = appShell();
  mount(main, loading());
  await loadInto(
    main,
    () => get('/projects'),
    ({ projects }) => [
      pageHead(
        'Projects',
        'A project groups the prompts, test suites and providers for one product or feature.',
      ),
      projects.length ? h('section', { class: 'block' }, projectTable(projects)) : exampleSection(),
      h(
        'section',
        { class: 'block', 'aria-labelledby': 'new-project-title' },
        h(
          'header',
          null,
          h('h2', { id: 'new-project-title' }, projects.length ? 'New project' : 'Or start empty'),
        ),
        h('div', { class: 'panel panel-body' }, createForm()),
      ),
      projects.length ? exampleSection() : null,
    ],
  );
}
