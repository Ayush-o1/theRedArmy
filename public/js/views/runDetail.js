import { del, get, post } from '../api.js';
import { h, mount } from '../dom.js';
import {
  announce,
  confirmAction,
  errorAlert,
  pageHead,
  progressBar,
  statusBadge,
  toast,
} from '../components.js';
import { dateTime, duration, number, plural, shortId, usd } from '../format.js';
import { navigate } from '../router.js';
import { projectPage } from './common.js';
import { runLabel } from './runs.js';

const POLL_MS = 1500;
const isActive = (run) => run.status === 'QUEUED' || run.status === 'RUNNING';

function gateBanner(run) {
  if (isActive(run)) return null;
  const { gate } = run;
  const title =
    gate.status === 'passed'
      ? run.baselineRunId
        ? 'Gate passed: no regressions against the baseline'
        : 'Gate passed: every case passed'
      : 'Gate failed';
  return h(
    'div',
    { class: `gate ${gate.status}`, role: 'status' },
    statusBadge(gate.status === 'passed' ? 'PASSED' : 'FAILED'),
    h(
      'div',
      null,
      h('strong', null, title),
      gate.reasons.length
        ? h(
            'ul',
            null,
            gate.reasons.map((r) => h('li', null, r)),
          )
        : null,
    ),
  );
}

function stats(run) {
  const p = run.progress;
  const done = (p.PASSED ?? 0) + (p.FAILED ?? 0) + (p.ERROR ?? 0) + (p.CANCELLED ?? 0);
  const item = (label, value) => h('div', null, h('dt', null, label), h('dd', null, value));
  return [
    progressBar({
      total: run.totalCases,
      passed: p.PASSED,
      failed: p.FAILED,
      errored: p.ERROR,
      running: p.RUNNING,
    }),
    isActive(run)
      ? h(
          'p',
          { class: 'queue', 'aria-label': 'Job queue' },
          h('span', null, h('b', null, number(p.PENDING ?? 0)), ' waiting in the queue'),
          h('span', null, h('b', null, number(p.RUNNING ?? 0)), ' running on a worker'),
          h('span', null, h('b', null, number(done)), ' finished'),
        )
      : null,
    h(
      'dl',
      { class: 'stats', style: { marginTop: '12px' } },
      item('Progress', `${done}/${run.totalCases}`),
      item('Passed', number(p.PASSED ?? 0)),
      item('Failed', number(p.FAILED ?? 0)),
      item('Errors', number(p.ERROR ?? 0)),
      item('From cache', number(run.cases.filter((c) => c.cacheHit).length)),
      item('Est. cost', usd(run.cases.reduce((s, c) => s + c.costUsd, 0))),
      item('Duration', duration(run.startedAt, run.finishedAt)),
    ),
  ];
}

function assertionList(results) {
  if (!results?.length)
    return h('p', { class: 'muted small' }, 'No assertions: this case only checks that the model answered.');
  return h(
    'ul',
    { class: 'assertions' },
    results.map((r) =>
      h(
        'li',
        null,
        h('span', { class: r.passed ? 'ok' : 'no', 'aria-hidden': 'true' }, r.passed ? '✓' : '✕'),
        h('span', { class: 'sr-only' }, r.passed ? 'Passed:' : 'Failed:'),
        h('code', null, r.type),
        h('span', { class: r.passed ? 'muted' : '' }, r.passed ? '' : r.message),
      ),
    ),
  );
}

// The first reason a case did not pass, shown without expanding the row.
export function failureReason(c) {
  if (c.error) return { text: c.error, error: true };
  const failed = (c.assertionResults ?? []).find((r) => !r.passed);
  return failed ? { text: `${failed.type}: ${failed.message}`, error: false } : null;
}

function caseRow(c, openNames, category) {
  const reason = c.status === 'FAILED' || c.status === 'ERROR' ? failureReason(c) : null;
  const meta = [
    category === 'regressed'
      ? h('span', { class: 'tag regressed', title: 'Passed in the baseline run, fails now' }, 'Regressed')
      : null,
    category === 'fixed'
      ? h('span', { class: 'tag', title: 'Failed in the baseline run, passes now' }, 'Fixed')
      : null,
    c.cacheHit ? h('span', { class: 'tag' }, 'cached') : null,
    c.attempts > 1
      ? h('span', { class: 'tag', title: 'Transient errors were retried' }, `${c.attempts} attempts`)
      : null,
    c.latencyMs != null ? h('span', { class: 'muted small' }, `${c.latencyMs} ms`) : null,
  ];
  const details = h(
    'details',
    { class: 'case', open: openNames.has(c.caseName) },
    h(
      'summary',
      null,
      statusBadge(c.status),
      h(
        'span',
        { class: 'case-title' },
        h('span', { class: 'case-name' }, c.caseName),
        reason ? h('span', { class: `case-reason${reason.error ? ' error' : ''}` }, reason.text) : null,
      ),
      h('span', { class: 'actions case-meta' }, meta),
    ),
    h(
      'div',
      { class: 'case-body' },
      c.error ? h('div', { class: 'alert' }, c.error) : null,
      c.assertionResults ? h('div', null, h('h3', null, 'Checks'), assertionList(c.assertionResults)) : null,
      h(
        'div',
        { class: 'two' },
        // Long text scrolls inside the box, so the boxes are focusable (WCAG 2.1.1).
        h(
          'div',
          null,
          h('h3', null, 'Prompt sent'),
          h('pre', { tabindex: 0, 'aria-label': 'Prompt sent' }, c.renderedPrompt ?? '—'),
        ),
        h(
          'div',
          null,
          h('h3', null, 'Model output'),
          h('pre', { tabindex: 0, 'aria-label': 'Model output' }, c.output ?? '—'),
        ),
      ),
      h(
        'p',
        { class: 'muted small' },
        `Variables: ${JSON.stringify(c.variables)} · Tokens: ${c.inputTokens} in / ${c.outputTokens} out · Cost: ${usd(c.costUsd)}`,
      ),
    ),
  );
  // Remember which rows are open so polling does not collapse them.
  details.addEventListener('toggle', () => {
    if (details.open) openNames.add(c.caseName);
    else openNames.delete(c.caseName);
  });
  return details;
}

// [key, label, predicate(case, category)]
const FILTERS = [
  ['all', 'All', () => true],
  ['regressed', 'Regressed', (c, category) => category === 'regressed'],
  ['failing', 'Not passing', (c) => c.status === 'FAILED' || c.status === 'ERROR'],
  ['passed', 'Passed', (c) => c.status === 'PASSED'],
];

export async function runDetailView({ projectId, runId }) {
  const page = await projectPage(projectId, 'runs');
  if (!page) return;
  const { main } = page;
  const path = `/projects/${projectId}/runs/${runId}`;
  const openNames = new Set();
  let filter = 'all';
  let timer = null;
  let stopped = false;
  let wasActive = null;
  // caseName -> comparison category ('regressed', 'fixed', ...), loaded once
  // the run has finished and only if it has a baseline.
  let categories = null;

  function render(run) {
    const categoryOf = (c) => categories?.get(c.caseName) ?? null;
    const fn = FILTERS.find(([key]) => key === filter)[2];
    const visible = run.cases.filter((c) => fn(c, categoryOf(c)));
    const filters = FILTERS.filter(([key]) => key !== 'regressed' || categories);
    const actions = [];
    if (isActive(run)) {
      actions.push(
        h(
          'button',
          {
            type: 'button',
            class: 'danger',
            onclick: async () => {
              if (
                !confirmAction('Cancel this run? Cases already running will finish; the rest will not start.')
              )
                return;
              try {
                await post(`${path}/cancel`);
                refresh();
              } catch (err) {
                toast(err.message, { error: true });
              }
            },
          },
          'Cancel run',
        ),
      );
    } else {
      if (run.baselineRunId) {
        actions.push(
          h(
            'a',
            { class: 'btn', href: `#/p/${projectId}/compare?base=${run.baselineRunId}&head=${run.id}` },
            'Compare with baseline',
          ),
        );
      }
      actions.push(
        h(
          'button',
          {
            type: 'button',
            onclick: async () => {
              try {
                const { run: next } = await post(`/projects/${projectId}/runs`, {
                  promptVersionId: run.promptVersionId,
                  suiteId: run.suiteId,
                  providerConfigId: run.providerConfigId,
                  baselineRunId: run.baselineRunId,
                  useCache: run.useCache,
                });
                navigate(`/p/${projectId}/runs/${next.id}`);
              } catch (err) {
                toast(err.message, { error: true });
              }
            },
          },
          'Run again',
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'danger',
            onclick: async () => {
              if (!confirmAction('Delete this run and its results?')) return;
              try {
                await del(path);
                toast('Run deleted');
                navigate(`/p/${projectId}/runs`);
              } catch (err) {
                toast(err.message, { error: true });
              }
            },
          },
          'Delete',
        ),
      );
    }

    mount(
      main,
      pageHead(
        [`Run `, h('span', { class: 'mono' }, shortId(run.id)), ' ', statusBadge(run.status)],
        [
          h('a', { href: `#/p/${projectId}/prompts/${run.promptVersion.prompt.id}` }, runLabel(run)),
          ` on ${run.suite.name} via ${run.providerConfig.name} (${run.providerConfig.model}) · started ${dateTime(run.createdAt)}`,
          run.baselineRunId
            ? [
                ' · baseline ',
                h(
                  'a',
                  { href: `#/p/${projectId}/runs/${run.baselineRunId}`, class: 'mono' },
                  shortId(run.baselineRunId),
                ),
              ]
            : null,
        ],
        ...actions,
      ),
      stats(run),
      gateBanner(run),
      run.comparison && !isActive(run)
        ? h(
            'p',
            { class: 'muted' },
            `Against the baseline: ${plural(run.comparison.regressed, 'regression')}, ${run.comparison.fixed} fixed, ${run.comparison.still_failing} still failing.`,
          )
        : null,
      h(
        'section',
        { class: 'block', style: { marginTop: '20px' } },
        h(
          'header',
          null,
          h('h2', null, 'Test cases'),
          h(
            'div',
            { class: 'filters', role: 'group', 'aria-label': 'Filter cases' },
            filters.map(([key, label, f]) =>
              h(
                'button',
                {
                  type: 'button',
                  'aria-pressed': String(filter === key),
                  onclick: () => {
                    filter = key;
                    render(run);
                  },
                },
                `${label} (${run.cases.filter((c) => f(c, categoryOf(c))).length})`,
              ),
            ),
          ),
        ),
        visible.length
          ? h(
              'div',
              { class: 'panel' },
              visible.map((c) => caseRow(c, openNames, categoryOf(c))),
            )
          : h('p', { class: 'muted' }, 'No cases match this filter.'),
      ),
    );
  }

  async function loadCategories(run) {
    if (categories || !run.baselineRunId || isActive(run)) return;
    try {
      const cmp = await get(`/projects/${projectId}/runs/compare?base=${run.baselineRunId}&head=${run.id}`);
      categories = new Map(cmp.items.map((i) => [i.caseName, i.category]));
    } catch {
      // The markers are an extra; the page works without them.
    }
  }

  async function refresh() {
    try {
      const { run } = await get(path);
      if (stopped || !main.isConnected) return;
      await loadCategories(run);
      if (stopped || !main.isConnected) return;
      render(run);
      const active = isActive(run);
      if (wasActive && !active) {
        announce(
          `Run ${run.status.toLowerCase()}: ${run.progress.PASSED ?? 0} passed, ${(run.progress.FAILED ?? 0) + (run.progress.ERROR ?? 0)} not passing. Gate ${run.gate.status}.`,
        );
      }
      wasActive = active;
      if (active) timer = setTimeout(refresh, POLL_MS);
    } catch (err) {
      if (!stopped && main.isConnected) mount(main, errorAlert(err));
    }
  }

  await refresh();
  // Cleanup when navigating away: stop polling.
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
