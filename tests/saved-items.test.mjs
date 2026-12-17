import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SAVED, parseSaved, productKey, savedKeys, serializeSaved, toggleSaved,
} from '../src/lib/savedItems.ts';

const p = (asin, extra = {}) => ({ title: `Item ${asin}`, url: `https://example.com/${asin}`, asin, ...extra });

test('productKey uses asin, falls back to url', () => {
  assert.equal(productKey(p('A1')), 'A1');
  assert.equal(productKey({ title: 't', url: 'https://x/y' }), 'https://x/y');
});

test('toggleSaved adds newest first, then removes', () => {
  let s = toggleSaved([], p('A1'));
  s = toggleSaved(s, p('B2'));
  assert.deepEqual(s.map(productKey), ['B2', 'A1']);
  s = toggleSaved(s, p('A1'));
  assert.deepEqual(s.map(productKey), ['B2']);
});

test('items saved in one search stay when another search runs', () => {
  // The bug this fixes: the Saved tab used to filter the *current* results.
  const saved = toggleSaved([], p('FROM_SEARCH_1'));
  const keys = savedKeys(saved);
  assert.ok(keys.has('FROM_SEARCH_1'));
  assert.equal(saved[0].title, 'Item FROM_SEARCH_1');
});

test('toggleSaved caps the list', () => {
  let s = [];
  for (let i = 0; i < MAX_SAVED + 5; i++) s = toggleSaved(s, p(`X${i}`));
  assert.equal(s.length, MAX_SAVED);
  assert.equal(productKey(s[0]), `X${MAX_SAVED + 4}`);
});

test('round trip through storage', () => {
  const s = [p('A1', { price: 9.99 }), p('B2')];
  assert.deepEqual(parseSaved(serializeSaved(s)), s);
});

test('parseSaved survives bad storage', () => {
  assert.deepEqual(parseSaved(null), []);
  assert.deepEqual(parseSaved(''), []);
  assert.deepEqual(parseSaved('{not json'), []);
  assert.deepEqual(parseSaved('{"a":1}'), []);
  const mixed = JSON.stringify([null, 3, { title: 'no url' }, { url: 'u' }, p('A1'), p('A1')]);
  assert.deepEqual(parseSaved(mixed).map(productKey), ['A1']);
});
