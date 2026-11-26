import { test } from 'node:test';
import assert from 'node:assert/strict';
import { providerFromUrl, resolveMock } from './data.ts';

test('provider detected from request URL', () => {
  assert.equal(providerFromUrl('https://catbox.moe/user/api.php'), 'catbox');
  assert.equal(providerFromUrl('https://litterbox.catbox.moe/resources/internals/api.php'), 'litterbox');
  assert.equal(providerFromUrl('https://bucket.cos.ap-guangzhou.myqcloud.com/a.png'), 'cos');
  assert.equal(providerFromUrl('https://unknown.test/'), null);
});

test('every provider has a mock response', () => {
  const urls: Record<string, string> = {
    catbox: 'https://catbox.moe/user/api.php',
    litterbox: 'https://litterbox.catbox.moe/resources/internals/api.php',
    uguu: 'https://uguu.se/upload',
    tmpfiles: 'https://tmpfiles.org/api/v1/upload',
    tempsh: 'https://temp.sh/upload',
    x0at: 'https://x0.at/',
    imgur: 'https://api.imgur.com/3/image',
    smms: 'https://sm.ms/api/v2/upload',
    github: 'https://api.github.com/repos/me/imgs/contents/a.png',
    oss: 'https://bucket.oss-cn-hangzhou.aliyuncs.com/a.png',
    cos: 'https://bucket.cos.ap-guangzhou.myqcloud.com/a.png',
    qiniu: 'https://upload.qiniup.com',
    s3: 'https://bucket.s3.us-east-1.amazonaws.com/a.png',
  };
  for (const [id, url] of Object.entries(urls)) {
    const result = resolveMock(url);
    assert.ok(result, `missing mock for ${id}`);
    assert.equal(result.status, 200);
  }
});

test('failure injection produces a clear error body', () => {
  const catbox = resolveMock('https://catbox.moe/user/api.php', 'catbox');
  assert.equal(catbox?.status, 200);
  assert.match(catbox?.text ?? '', /disabled/i);
  assert.equal(resolveMock('https://api.imgur.com/3/image', 'imgur')?.status, 403);
});
