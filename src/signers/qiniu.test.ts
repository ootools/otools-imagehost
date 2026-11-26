import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { base64ToBytes } from './crypto.ts';
import { qiniuPolicy, qiniuToken } from './qiniu.ts';

test('Qiniu policy contains scope and deadline', () => {
  const now = new Date('2026-11-26T10:00:00Z');
  const policy = qiniuPolicy('images', now);
  const decoded = JSON.parse(new TextDecoder().decode(base64ToBytes(policy))) as Record<string, unknown>;
  assert.equal(decoded.scope, 'images');
  assert.equal(decoded.deadline, Math.floor(now.getTime() / 1000) + 3600);
  assert.ok(!policy.includes('='));
});

test('Qiniu upload token matches independent node:crypto implementation', () => {
  const policy = qiniuPolicy('images', new Date('2026-11-26T10:00:00Z'));
  const signature = createHmac('sha1', 'sk').update(policy).digest('hex');
  assert.equal(qiniuToken('ak', 'sk', policy), `ak:${signature}:${policy}`);
});
