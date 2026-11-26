import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { applyFilenameRule, extensionOf } from './filename.ts';
import { utf8 } from './signers/crypto.ts';

const ctx = {
  name: 'my photo?.PNG',
  bytes: utf8('hello'),
  mime: 'image/png',
  now: new Date(2026, 10, 26, 10, 5, 7),
  index: 2,
};

test('filename rule expands date, hash and index tokens', () => {
  const name = applyFilenameRule('{name}-{yyyyMMddHHmmss}-{hash6}-{index}.{ext}', ctx);
  const hash6 = createHash('sha256').update('hello').digest('hex').slice(0, 6);
  assert.equal(name, `my photo--20261126100507-${hash6}-3.png`);
});

test('filename sanitizes illegal characters', () => {
  const name = applyFilenameRule('{name}', { ...ctx, name: '../../evil:name?.png' });
  assert.ok(!/[\\/:*?"<>|]/.test(name));
  assert.ok(name.endsWith('.png'));
});

test('unknown tokens stay literal and extension is inferred from mime', () => {
  assert.equal(extensionOf('noext', 'image/jpeg'), 'jpg');
  const name = applyFilenameRule('{name}-{unknown}', { ...ctx, name: 'plain.png' });
  assert.ok(name.includes('{unknown}'));
});
