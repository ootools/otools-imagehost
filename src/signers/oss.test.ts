import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { ossAuthorization, ossStringToSign } from './oss.ts';

test('OSS canonical string to sign', () => {
  assert.equal(
    ossStringToSign('image/png', 'Thu, 26 Nov 2026 10:00:00 GMT', 'my-bucket', 'images/a.png'),
    'PUT\n\nimage/png\nThu, 26 Nov 2026 10:00:00 GMT\n/my-bucket/images/a.png',
  );
});

test('OSS authorization matches independent node:crypto implementation', () => {
  const sts = ossStringToSign('image/png', 'Thu, 26 Nov 2026 10:00:00 GMT', 'my-bucket', 'images/a.png');
  const signature = createHmac('sha1', 'secret').update(sts).digest('base64');
  assert.equal(ossAuthorization('access-key', 'secret', sts), `OSS access-key:${signature}`);
});
