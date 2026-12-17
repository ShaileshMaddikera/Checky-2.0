import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSearchCoalescer, normalizeQuery } from '../src/lib/searchCoalescer.ts';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('normalizeQuery folds case and spacing', () => {
  assert.equal(normalizeQuery('  Wireless   EARBUDS '), 'wireless earbuds');
});

test('concurrent identical searches share one fetch', async () => {
  let calls = 0;
  const d = deferred();
  const c = createSearchCoalescer(() => { calls++; return d.promise; });
  const a = c.get('usb c cable');
  const b = c.get('USB  C cable');
  assert.equal(c.isPending('usb c cable'), true);
  d.resolve([{ id: 1 }]);
  assert.deepEqual(await a, [{ id: 1 }]);
  assert.deepEqual(await b, [{ id: 1 }]);
  assert.equal(calls, 1);
  assert.equal(c.isPending('usb c cable'), false);
});

test('a repeat search inside the TTL is served from memory', async () => {
  let t = 0;
  let calls = 0;
  const c = createSearchCoalescer(async () => { calls++; return [calls]; }, { ttlMs: 1000, now: () => t });
  assert.deepEqual(await c.get('lamp'), [1]);
  t = 999;
  assert.deepEqual(await c.get('lamp'), [1]);
  t = 2001;
  assert.deepEqual(await c.get('lamp'), [2]);
  assert.equal(calls, 2);
});

test('empty results and failures are not cached', async () => {
  let calls = 0;
  const results = [[], Promise.reject(new Error('boom')), ['ok']];
  const c = createSearchCoalescer(async () => results[calls++]);
  assert.deepEqual(await c.get('desk'), []);
  await assert.rejects(c.get('desk'), /boom/);
  assert.equal(c.isPending('desk'), false);
  assert.deepEqual(await c.get('desk'), ['ok']);
  assert.equal(calls, 3);
});

test('different queries do not share', async () => {
  let calls = 0;
  const c = createSearchCoalescer(async (q) => { calls++; return [q]; });
  await Promise.all([c.get('a'), c.get('b')]);
  assert.equal(calls, 2);
});

test('cache keeps at most maxEntries, dropping the oldest', async () => {
  const c = createSearchCoalescer(async (q) => [q], { maxEntries: 2 });
  await c.get('a'); await c.get('b'); await c.get('c');
  assert.equal(c.stats().cached, 2);
});
