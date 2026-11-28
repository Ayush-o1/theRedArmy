// Word-level diff between two texts, for the comparison page. Pure functions,
// no DOM, so it is unit-tested in Node (test/unit/diff.test.js).
//
// Tokens carry the whitespace that follows them, so joining the tokens of
// either side reproduces that text exactly. The diff is a classic
// longest-common-subsequence table: O(n·m) time and memory, which is why
// inputs above MAX_CELLS fall back to "the whole text changed" rather than
// freezing the page.

export const MAX_CELLS = 4_000_000; // e.g. two outputs of 2,000 words each

// Words (letters, digits and joiners such as MM-240402 or don't) and runs of
// punctuation are separate tokens, so "name." vs "name and more." diffs as
// the removed words, not as a changed "name.".
const TOKEN = /[\p{L}\p{N}_'’-]+\s*|[^\p{L}\p{N}_'’\s-]+\s*|\s+/gu;

export function tokenize(text) {
  return String(text ?? '').match(TOKEN) ?? [];
}

/**
 * Returns [{ type: 'same' | 'del' | 'ins', text, before? }] where 'del' is
 * only in `before` and 'ins' only in `after`. A 'same' part's `text` is as it
 * appears in `after` and its `before` as it appears in `before` (they can
 * differ in whitespace). Adjacent parts of the same type are merged.
 * `tooLarge` is true when the inputs exceeded MAX_CELLS.
 */
export function diffWords(before, after) {
  const a = tokenize(before);
  const b = tokenize(after);
  if (a.length * b.length > MAX_CELLS) {
    return {
      tooLarge: true,
      parts: merge([
        { type: 'del', text: a.join('') },
        { type: 'ins', text: b.join('') },
      ]),
    };
  }

  // Compare words without their trailing whitespace, so a reflowed line does
  // not count as a change.
  const key = (t) => t.trimEnd();
  const n = a.length;
  const m = b.length;
  // lcs[i][j] = length of the LCS of a[i..] and b[j..], in one flat array.
  const width = m + 1;
  const lcs = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * width + j] =
        key(a[i]) === key(b[j])
          ? lcs[(i + 1) * width + j + 1] + 1
          : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }

  const parts = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(a[i]) === key(b[j])) {
      parts.push({ type: 'same', text: b[j], before: a[i] });
      i++;
      j++;
    } else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
      parts.push({ type: 'del', text: a[i++] });
    } else {
      parts.push({ type: 'ins', text: b[j++] });
    }
  }
  while (i < n) parts.push({ type: 'del', text: a[i++] });
  while (j < m) parts.push({ type: 'ins', text: b[j++] });
  return { tooLarge: false, parts: merge(parts) };
}

function merge(parts) {
  const out = [];
  for (const part of parts) {
    if (!part.text) continue;
    const last = out.at(-1);
    if (last && last.type === part.type) {
      last.text += part.text;
      if (part.before != null) last.before += part.before;
    } else out.push({ ...part });
  }
  return out;
}

/** The text of one side: 'before' (same + del) or 'after' (same + ins). */
export function sideText(parts, which) {
  return parts
    .map((p) =>
      p.type === 'same'
        ? which === 'before'
          ? p.before
          : p.text
        : p.type === (which === 'before' ? 'del' : 'ins')
          ? p.text
          : '',
    )
    .join('');
}

/** Counts of words removed and added, for a one-line summary. */
export function diffStats(parts) {
  const words = (text) => tokenize(text).filter((t) => t.trim()).length;
  return {
    removed: parts.filter((p) => p.type === 'del').reduce((n, p) => n + words(p.text), 0),
    added: parts.filter((p) => p.type === 'ins').reduce((n, p) => n + words(p.text), 0),
  };
}
