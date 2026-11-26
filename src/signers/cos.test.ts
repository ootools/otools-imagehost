import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { signCos } from './cos.ts';

const now = new Date('2026-11-26T10:00:00Z');
const secretId = 'AKIDEXAMPLE';
const secretKey = 'cos-secret-key';
const host = 'bucket-123.cos.ap-guangzhou.myqcloud.com';
const key = 'images/2026/11/photo.png';

test('COS http string and keyTime shape', () => {
  const signed = signCos(secretId, secretKey, host, key, now);
  const seconds = Math.floor(now.getTime() / 1000);
  assert.equal(signed.keyTime, `${seconds - 60};${seconds + 600}`);
  assert.equal(signed.httpString, `put\n/${key}\n\n${host}\n`);
  assert.match(signed.stringToSign, /^sha1\n\d+;\d+\n[0-9a-f]{40}\n$/);
});

test('COS signature matches independent node:crypto implementation', () => {
  const signed = signCos(secretId, secretKey, host, key, now);
  const signKey = createHmac('sha1', secretKey).update(signed.keyTime).digest('hex');
  const httpSha = createHash('sha1').update(`put\n/${key}\n\n${host}\n`).digest('hex');
  const sts = `sha1\n${signed.keyTime}\n${httpSha}\n`;
  const signature = createHmac('sha1', signKey).update(sts).digest('hex');
  assert.equal(
    signed.authorization,
    `q-sign-algorithm=sha1&q-ak=${secretId}&q-sign-time=${signed.keyTime}&q-key-time=${signed.keyTime}&q-header-list=host&q-url-param-list=&q-signature=${signature}`,
  );
});
