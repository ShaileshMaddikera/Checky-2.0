import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientKey, createRateLimiter } from '../src/lib/rateLimit.ts';

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('allows up to the limit, then refuses with a retry time', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 3, windowMs: 60_000, now: c.now });
  assert.deepEqual(rl.check('a'), { ok: true, remaining: 2 });
  assert.deepEqual(rl.check('a'), { ok: true, remaining: 1 });
  assert.deepEqual(rl.check('a'), { ok: true, remaining: 0 });
  c.advance(15_000);
  assert.deepEqual(rl.check('a'), { ok: false, retryAfterSec: 45 });
});

test('a new window starts after windowMs', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
  assert.equal(rl.check('a').ok, true);
  assert.equal(rl.check('a').ok, false);
  c.advance(1000);
  assert.equal(rl.check('a').ok, true);
});

test('clients are counted separately', () => {
  const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
  assert.equal(rl.check('a').ok, true);
  assert.equal(rl.check('b').ok, true);
  assert.equal(rl.check('a').ok, false);
});

test('retry time is at least one second', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
  rl.check('a');
  c.advance(999);
  assert.deepEqual(rl.check('a'), { ok: false, retryAfterSec: 1 });
});

test('memory stays bounded: expired keys go first, then the oldest', () => {
  const c = clock();
  const rl = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 3, now: c.now });
  rl.check('a');
  rl.check('b');
  rl.check('c');
  c.advance(1000); // a, b, c expire
  rl.check('d');
  assert.equal(rl.size(), 1);
  rl.check('e');
  rl.check('f');
  rl.check('g'); // full of live keys: oldest (d) is dropped
  assert.equal(rl.size(), 3);
  assert.equal(rl.check('d').ok, true);
});

test('rejects nonsense options', () => {
  assert.throws(() => createRateLimiter({ limit: 0, windowMs: 1000 }));
  assert.throws(() => createRateLimiter({ limit: 1, windowMs: 0 }));
});

test('clientKey takes the first forwarded address', () => {
  const h = (o) => new Headers(o);
  assert.equal(clientKey(h({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })), '203.0.113.7');
  assert.equal(clientKey(h({ 'x-real-ip': '198.51.100.2' })), '198.51.100.2');
  assert.equal(clientKey(h({ 'x-forwarded-for': ' , ' , 'x-real-ip': '198.51.100.2' })), '198.51.100.2');
  assert.equal(clientKey(h({})), 'unknown');
  assert.equal(clientKey(h({ 'x-forwarded-for': 'x'.repeat(200) })).length, 64);
});
