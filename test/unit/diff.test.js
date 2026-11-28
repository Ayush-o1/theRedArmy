import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CELLS, diffStats, diffWords, sideText, tokenize } from '../../public/js/diff.js';

test('diff: tokens keep their whitespace, so joining them restores the text', () => {
  const text = 'Hi Priya,\n\nyour order  MM-240402 is on its way. ';
  assert.equal(tokenize(text).join(''), text);
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize(null), []);
});

test('diff: identical texts are a single unchanged part', () => {
  const { parts, tooLarge } = diffWords('same words here', 'same words here');
  assert.equal(tooLarge, false);
  assert.deepEqual(parts, [{ type: 'same', text: 'same words here', before: 'same words here' }]);
});

test('diff: each side is rebuilt exactly, including its own whitespace', () => {
  const before = 'Customer: Priya Nair (Kochi)\nOrder number: MM-240402\nPlease cancel my order.';
  const after = 'Customer: Priya Nair\nPlease cancel my order now.';
  const { parts } = diffWords(before, after);
  assert.equal(sideText(parts, 'before'), before);
  assert.equal(sideText(parts, 'after'), after);
});

test('diff: reports removed and added words, merging neighbours of the same type', () => {
  const { parts } = diffWords('quote the order number MM-1 today', 'quote the number today');
  assert.deepEqual(
    parts.map((p) => p.type),
    ['same', 'del', 'same', 'del', 'same'],
  );
  assert.deepEqual(diffStats(parts), { removed: 2, added: 0 });
  assert.deepEqual(diffStats(diffWords('a b', 'a c d').parts), { removed: 1, added: 2 });
});

test('diff: punctuation is its own token, so only the removed words are marked', () => {
  const { parts } = diffWords('Greet them by name and quote the order number.', 'Greet them by name.');
  assert.deepEqual(
    parts.map((p) => [p.type, p.text]),
    [
      ['same', 'Greet them by name'],
      ['del', 'and quote the order number'],
      ['same', '.'],
    ],
  );
  assert.deepEqual(diffStats(parts), { removed: 5, added: 0 });
});

test('diff: changed whitespace alone is not a change', () => {
  const { parts } = diffWords('one two\nthree', 'one two three');
  assert.ok(parts.every((p) => p.type === 'same'));
});

test('diff: inputs too large to diff fall back to whole-text replacement', () => {
  const big = Array.from({ length: Math.ceil(Math.sqrt(MAX_CELLS)) + 10 }, (_, i) => `w${i}`).join(' ');
  const { tooLarge, parts } = diffWords(big, `${big} extra`);
  assert.equal(tooLarge, true);
  assert.deepEqual(
    parts.map((p) => p.type),
    ['del', 'ins'],
  );
});
