import { get } from '../api.js';
import { h, mount } from '../dom.js';
import { emptyState, pageHead, statusBadge } from '../components.js';
import { diffStats, diffWords } from '../diff.js';
import { plural, shortId } from '../format.js';
import { currentQuery } from '../router.js';
import { loadInto, projectPage } from './common.js';
import { runLabel } from './runs.js';

export const CATEGORY = {
  regressed: ['Regressed', 'fail'],
  fixed: ['Fixed', 'pass'],
  still_failing: ['Still failing', 'warn'],
  added: ['New case', ''],
  removed: ['Removed case', ''],
  pending: ['Not finished', 'active'],
  other: ['Other', ''],
  still_passing: ['Still passing', 'pass'],
};

// Why a side did not pass: the failed checks, or the error.
function failures(side) {
  const items = [
    side.error ? `Error: ${side.error}` : null,
    ...(side.assertionResults ?? []).filter((r) => !r.passed).map((r) => `${r.type}: ${r.message}`),
  ].filter(Boolean);
  return items.length
    ? h(
        'ul',
        { class: 'check-fail' },
        items.map((t) => h('li', null, t)),
      )
    : null;
}

// Output text with the diff highlighted: removed words on the baseline side,
// added words on the new side. Text nodes only, never HTML.
function outputBlock(text, parts, show) {
  // Output boxes scroll when long, so they are focusable (WCAG 2.1.1).
  if (!parts) return h('pre', { tabindex: 0 }, text ?? '—');
  return h(
    'pre',
    { tabindex: 0 },
    parts
      .filter((p) => p.type === 'same' || p.type === show)
      .map((p) =>
        p.type === 'same'
          ? show === 'del'
            ? p.before
            : p.text
          : h(show, { class: 'diff', title: show === 'del' ? 'Removed' : 'Added' }, p.text),
      ),
  );
}

function side(label, s, parts, show) {
  if (!s)
    return h(
      'div',
      { class: 'cmp-side' },
      h('h3', null, label),
      h('p', { class: 'muted' }, 'Not in this run.'),
    );
  return h(
    'div',
    { class: 'cmp-side' },
    h('div', { class: 'side-head' }, h('h3', null, label), statusBadge(s.status)),
    failures(s),
    outputBlock(s.output, parts, show),
  );
}

function caseCard(item) {
  const [label, style] = CATEGORY[item.category];
  const canDiff = item.base?.output != null && item.head?.output != null && item.outputChanged;
  const diff = canDiff ? diffWords(item.base.output, item.head.output) : null;
  const stats = diff ? diffStats(diff.parts) : null;
  return h(
    'article',
    { class: 'cmp-case', 'aria-label': `${item.caseName}: ${label}` },
    h(
      'header',
      null,
      h('h2', null, item.caseName),
      h('span', { class: `badge ${style}` }, label),
      stats
        ? h(
            'span',
            { class: 'muted small' },
            diff.tooLarge
              ? 'Output changed (too long for a word diff)'
              : `Output changed: ${plural(stats.removed, 'word')} removed, ${plural(stats.added, 'word')} added`,
          )
        : h('span', { class: 'muted small' }, item.outputChanged ? 'Output changed' : 'Same output'),
    ),
    h(
      'div',
      { class: 'cmp-sides' },
      side('Baseline', item.base, diff?.parts, 'del'),
      side('This run', item.head, diff?.parts, 'ins'),
    ),
  );
}

export async function compareView({ projectId }) {
  const page = await projectPage(projectId, 'runs');
  if (!page) return;
  const q = currentQuery();
  const baseId = q.get('base');
  const headId = q.get('head');
  if (!baseId || !headId) {
    mount(
      page.main,
      pageHead('Compare runs'),
      emptyState(
        'Pick two runs to compare',
        'Open a run that has a baseline and choose "Compare with baseline".',
        h('a', { class: 'btn', href: `#/p/${projectId}/runs` }, 'Go to runs'),
      ),
    );
    return;
  }

  await loadInto(
    page.main,
    () =>
      get(
        `/projects/${projectId}/runs/compare?base=${encodeURIComponent(baseId)}&head=${encodeURIComponent(headId)}`,
      ),
    (cmp) => {
      const runLink = (run) =>
        h('a', { href: `#/p/${projectId}/runs/${run.id}` }, `${shortId(run.id)} · ${runLabel(run)}`);
      // Order by how much attention a case needs.
      const order = Object.keys(CATEGORY);
      const items = [...cmp.items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
      const unchanged = items.filter((i) => i.category === 'still_passing');
      const changed = items.filter((i) => i.category !== 'still_passing');

      const list = h('div', { class: 'cmp-list' });
      let showUnchanged = false;
      const toggle = h('button', { type: 'button', 'aria-pressed': 'false' });
      const draw = () => {
        toggle.textContent = `Show ${plural(unchanged.length, 'case')} that passed in both runs`;
        toggle.setAttribute('aria-pressed', String(showUnchanged));
        mount(list, (showUnchanged ? items : changed).map(caseCard));
      };
      toggle.addEventListener('click', () => {
        showUnchanged = !showUnchanged;
        draw();
      });
      draw();

      return [
        pageHead('Compare runs', ['Baseline ', runLink(cmp.base), ' → this run ', runLink(cmp.head)]),
        cmp.warnings.map((w) => h('div', { class: 'notice' }, w)),
        h(
          'div',
          { class: 'cmp-summary', role: 'group', 'aria-label': 'Summary' },
          Object.entries(CATEGORY)
            .filter(([key]) => cmp.summary[key] > 0)
            .map(([key, [label, style]]) =>
              h('span', { class: `badge ${style}` }, `${cmp.summary[key]} ${label.toLowerCase()}`),
            ),
          h('span', { class: 'badge' }, `${cmp.summary.outputChanged} with changed output`),
        ),
        h(
          'p',
          { class: 'diff-legend' },
          h('span', null, h('del', { class: 'diff' }, 'struck through'), ' = only in the baseline output'),
          h('span', null, h('ins', { class: 'diff' }, 'highlighted'), ' = only in this run'),
        ),
        changed.length
          ? null
          : emptyState('No differences in outcome', 'Every case that passed before still passes.'),
        unchanged.length ? h('div', { class: 'toolbar' }, toggle) : null,
        list,
      ];
    },
  );
}
