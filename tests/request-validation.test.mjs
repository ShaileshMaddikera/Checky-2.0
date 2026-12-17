// Run with: npm test   (Node 22.6+, no extra packages)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRoom,
  checkKeyword,
  newIdentity,
  MAX_KEYWORD_LENGTH,
} from '../src/lib/requestValidation.ts';

test('accepts rooms the browser creates', () => {
  assert.deepEqual(checkRoom('checky-room-ab12cd34'), { ok: true, room: 'checky-room-ab12cd34' });
});

test('rejects missing or foreign room names', () => {
  for (const room of [null, '', 'checky-room', 'checky-room-', 'other-room', 'checky-room-AB12', 'checky-room-a/b', 'checky-room-' + 'a'.repeat(33)]) {
    assert.equal(checkRoom(room).ok, false, `room ${JSON.stringify(room)} should be rejected`);
  }
});

test('identities are server-generated and unique', () => {
  const a = newIdentity();
  const b = newIdentity();
  assert.match(a, /^user-[0-9a-f]{12}$/);
  assert.notEqual(a, b);
});

test('keyword is trimmed and whitespace collapsed', () => {
  assert.deepEqual(checkKeyword('  Kraft   mac and\ncheese '), { ok: true, query: 'Kraft mac and cheese' });
});

test('keyword must be a non-empty string', () => {
  for (const k of [undefined, null, 42, '', '   ', ['x']]) {
    assert.equal(checkKeyword(k).ok, false);
  }
});

test('keyword length is capped', () => {
  assert.equal(checkKeyword('a'.repeat(MAX_KEYWORD_LENGTH)).ok, true);
  assert.equal(checkKeyword('a'.repeat(MAX_KEYWORD_LENGTH + 1)).ok, false);
});
