import { get, post } from '../api.js';
import { h, mount } from '../dom.js';
import { asyncForm, emptyState, field, pageHead, runOutcomeBadge } from '../components.js';
import { shortId, timeAgo, usd } from '../format.js';
import { navigate } from '../router.js';
import { loadInto, projectPage } from './common.js';

export function runLabel(run) {
  return `${run.promptVersion.prompt.name} v${run.promptVersion.version}`;
}

function runsTable(projectId, runs) {
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      null,
      h('caption', { class: 'sr-only' }, 'Runs, newest first'),
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          h('th', null, 'Run'),
          h('th', null, 'Prompt'),
          h('th', { class: 'hide-sm' }, 'Suite'),
          h('th', { class: 'hide-sm' }, 'Provider'),
          h('th', null, 'Result'),
          h('th', { class: 'num hide-sm' }, 'Cost'),
          h('th', null, 'Created'),
        ),
      ),
      h(
        'tbody',
        null,
        runs.map((run) =>
          h(
            'tr',
            { class: 'clickable', onclick: () => navigate(`/p/${projectId}/runs/${run.id}`) },
            h(
              'td',
              null,
              h('a', { href: `#/p/${projectId}/runs/${run.id}`, class: 'mono' }, shortId(run.id)),
            ),
            h('td', null, runLabel(run)),
            h('td', { class: 'hide-sm' }, run.suite.name),
            h('td', { class: 'hide-sm' }, run.providerConfig.name),
            h(
              'td',
              null,
              runOutcomeBadge(run),
              run.status === 'COMPLETED' || run.status === 'CANCELLED'
                ? h('span', { class: 'muted small' }, ` ${run.passedCases}/${run.totalCases} passed`)
                : null,
            ),
            h(
              'td',
              { class: 'num hide-sm' },
              run.cachedCases === run.totalCases && run.totalCases > 0
                ? h('span', { title: 'Every case was served from cache' }, '$0 · cached')
                : usd(run.costUsd),
            ),
            h('td', { class: 'nowrap muted' }, timeAgo(run.createdAt)),
          ),
        ),
      ),
    ),
  );
}

/** The "start a run" form. Picks sensible defaults so one click is enough. */
function newRunForm(projectId, { prompts, suites, providers, completedRuns }) {
  const promptSelect = h(
    'select',
    { name: 'prompt', required: true },
    prompts.map((p) => h('option', { value: p.id }, p.name)),
  );
  const versionSelect = h('select', { name: 'promptVersionId', required: true });
  const suiteSelect = h(
    'select',
    { name: 'suiteId', required: true },
    suites.map((s) => h('option', { value: s.id }, `${s.name} (${s.caseCount} cases)`)),
  );
  const providerSelect = h(
    'select',
    { name: 'providerConfigId', required: true },
    providers.map((p) => h('option', { value: p.id }, `${p.name} · ${p.model}`)),
  );
  const baselineSelect = h(
    'select',
    { name: 'baselineRunId' },
    h('option', { value: '' }, 'None (every case must pass)'),
    completedRuns.map((r) =>
      h(
        'option',
        { value: r.id },
        `${shortId(r.id)} · ${runLabel(r)} · ${r.suite.name} · ${r.passedCases}/${r.totalCases} passed`,
      ),
    ),
  );
  const cache = h('input', { type: 'checkbox', name: 'useCache', checked: true });

  async function loadVersions() {
    versionSelect.replaceChildren(h('option', null, 'Loading…'));
    const { prompt } = await get(`/projects/${projectId}/prompts/${promptSelect.value}`);
    versionSelect.replaceChildren(
      ...prompt.versions.map((v) =>
        h('option', { value: v.id }, `v${v.version}${v.note ? ` · ${v.note}` : ''}`),
      ),
    );
  }
  promptSelect.addEventListener('change', loadVersions);
  loadVersions();

  return asyncForm({
    submitLabel: 'Start run',
    children: [
      h(
        'div',
        { class: 'row' },
        field('Prompt', promptSelect),
        field('Version', versionSelect),
        field('Test suite', suiteSelect),
        field('Provider', providerSelect),
      ),
      field(
        'Baseline run',
        baselineSelect,
        'With a baseline, only cases that passed before and fail now count against the gate.',
      ),
      h(
        'label',
        { class: 'check' },
        cache,
        'Reuse cached responses for identical prompts (only applies at temperature 0)',
      ),
    ],
    onSubmit: async () => {
      const { run } = await post(`/projects/${projectId}/runs`, {
        promptVersionId: versionSelect.value,
        suiteId: suiteSelect.value,
        providerConfigId: providerSelect.value,
        baselineRunId: baselineSelect.value || null,
        useCache: cache.checked,
      });
      navigate(`/p/${projectId}/runs/${run.id}`);
    },
  });
}

// Progress towards a first run, with completed steps ticked.
function setupChecklist(projectId, { prompts, suites, providers, hasRuns }) {
  const steps = [
    [
      providers.length > 0,
      'Add a provider',
      'The built-in simulator needs no API key.',
      `#/p/${projectId}/providers`,
    ],
    [prompts.length > 0, 'Create a prompt', 'A template with {{variables}}.', `#/p/${projectId}/prompts`],
    [
      suites.length > 0,
      'Create a test suite',
      'Cases: variables plus checks on the output.',
      `#/p/${projectId}/suites`,
    ],
    [hasRuns, 'Start a run', 'Use New run below once the first three steps are done.', null],
  ];
  const doneCount = steps.filter(([done]) => done).length;
  return h(
    'section',
    { class: 'block', 'aria-labelledby': 'setup-title' },
    h(
      'header',
      null,
      h('h2', { id: 'setup-title' }, 'Get started'),
      h('span', { class: 'muted small' }, `${doneCount} of ${steps.length} done`),
    ),
    h(
      'ol',
      { class: 'checklist' },
      steps.map(([done, title, text, href], i) =>
        h(
          'li',
          { class: done ? 'done' : null },
          h('span', { class: 'mark', 'aria-hidden': 'true' }, done ? '✓' : String(i + 1)),
          h(
            'span',
            null,
            h('span', { class: 'step-title' }, title),
            h('span', { class: 'sr-only' }, done ? ' (done)' : ' (to do)'),
            h('br'),
            h('span', { class: 'step-text' }, text),
          ),
          href && !done ? h('a', { class: 'btn', href }, title.replace(/^(Add|Create) an? /, 'Open ')) : null,
        ),
      ),
    ),
  );
}

const STATUSES = [
  ['', 'Any status'],
  ['QUEUED', 'Queued'],
  ['RUNNING', 'Running'],
  ['COMPLETED', 'Completed'],
  ['CANCELLED', 'Cancelled'],
];

// Filters above the history. Every option maps to a query parameter that
// GET /runs supports, so filtering happens in the database, not in the page.
function filterBar(prompts, suites, onChange) {
  const select = (name, label, options) =>
    field(
      label,
      h(
        'select',
        { name, onchange: onChange },
        options.map(([value, text]) => h('option', { value }, text)),
      ),
    );
  return h(
    'form',
    { class: 'toolbar', role: 'search', 'aria-label': 'Filter runs', onsubmit: (e) => e.preventDefault() },
    select('status', 'Status', STATUSES),
    select('promptId', 'Prompt', [['', 'Any prompt'], ...prompts.map((p) => [p.id, p.name])]),
    select('suiteId', 'Test suite', [['', 'Any suite'], ...suites.map((x) => [x.id, x.name])]),
    h('span', { class: 'count', 'aria-live': 'polite' }),
  );
}

export async function runsView({ projectId }) {
  const page = await projectPage(projectId, 'runs');
  if (!page) return;
  const base = `/projects/${projectId}`;

  await loadInto(
    page.main,
    async () => {
      const [runs, prompts, suites, providers, completed] = await Promise.all([
        get(`${base}/runs?limit=25`),
        get(`${base}/prompts`),
        get(`${base}/suites`),
        get(`${base}/providers`),
        get(`${base}/runs?limit=50&status=COMPLETED`),
      ]);
      return {
        runs,
        prompts: prompts.prompts,
        allSuites: suites.suites,
        suites: suites.suites.filter((s) => s.caseCount > 0),
        providers: providers.providers,
        completedRuns: completed.runs,
      };
    },
    (data) => {
      const hasRuns = data.runs.runs.length > 0;
      const ready = data.prompts.length && data.suites.length && data.providers.length;
      let cursor = data.runs.nextCursor;
      let allRuns = [...data.runs.runs];
      let query = '';

      const tableSlot = h('div');
      const moreButton = h('button', { type: 'button' }, 'Load older runs');
      const bar = hasRuns ? filterBar(data.prompts, data.allSuites, () => applyFilters()) : null;
      const count = bar?.querySelector('.count');

      const renderTable = () => {
        mount(
          tableSlot,
          allRuns.length
            ? runsTable(projectId, allRuns)
            : emptyState('No runs match these filters', 'Change or clear the filters above.'),
        );
        moreButton.hidden = !cursor;
        if (count) count.textContent = `${allRuns.length}${cursor ? '+' : ''} shown`;
      };

      async function applyFilters() {
        const params = new URLSearchParams();
        for (const el of bar.elements) if (el.name && el.value) params.set(el.name, el.value);
        query = params.toString() ? `&${params}` : '';
        tableSlot.setAttribute('aria-busy', 'true');
        try {
          const next = await get(`${base}/runs?limit=25${query}`);
          allRuns = [...next.runs];
          cursor = next.nextCursor;
          renderTable();
        } finally {
          tableSlot.removeAttribute('aria-busy');
        }
      }

      moreButton.addEventListener('click', async () => {
        moreButton.disabled = true;
        try {
          const next = await get(`${base}/runs?limit=25&cursor=${cursor}${query}`);
          allRuns.push(...next.runs);
          cursor = next.nextCursor;
          renderTable();
        } finally {
          moreButton.disabled = false;
        }
      });
      renderTable();

      return [
        pageHead('Runs', page.project.description || 'Run prompt versions against your test suites.'),
        hasRuns && ready ? null : setupChecklist(projectId, { ...data, hasRuns }),
        ready
          ? h(
              'details',
              { class: 'disclosure', open: !hasRuns },
              h('summary', null, 'New run'),
              h('div', { class: 'panel-body' }, newRunForm(projectId, data)),
            )
          : null,
        h(
          'section',
          { class: 'block', 'aria-labelledby': 'history-title' },
          h('header', null, h('h2', { id: 'history-title' }, 'Run history')),
          hasRuns
            ? [bar, tableSlot, h('div', { class: 'actions', style: { marginTop: '10px' } }, moreButton)]
            : emptyState('No runs yet', 'Runs you start will appear here, newest first.'),
        ),
      ];
    },
  );
}
