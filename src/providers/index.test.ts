import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HttpResult, PreparedFile, UploadContext } from '../types.ts';
import { UploadError } from '../types.ts';
import { defaultConfig, setCredential, setField } from '../config.ts';
import { checkProvider, getProvider, PROVIDERS } from './index.ts';

const file: PreparedFile = {
  name: 'photo.png',
  mime: 'image/png',
  bytes: new Uint8Array([1, 2, 3]),
  size: 3,
  originalBytes: new Uint8Array([1, 2, 3]),
};

function ctx(config = defaultConfig()): UploadContext {
  return { file, config, now: new Date('2026-11-26T10:00:00Z'), randomId: 'abc123' };
}

function res(status: number, text: string): HttpResult {
  return { status, text, bodyBase64: '', headers: {}, contentType: 'text/plain' };
}

function urlOf(id: Parameters<typeof getProvider>[0]): string {
  return getProvider(id).extract(res(200, 'https://img.test/a.png'), ctx()).url;
}

test('registry has 13 unique providers', () => {
  assert.equal(PROVIDERS.length, 13);
  assert.equal(new Set(PROVIDERS.map((provider) => provider.id)).size, 13);
});

test('plain-text providers extract the URL', () => {
  for (const id of ['catbox', 'litterbox', 'tempsh', 'x0at'] as const) {
    assert.equal(urlOf(id), 'https://img.test/a.png');
  }
});

test('catbox disabled message becomes a clear error', () => {
  assert.throws(
    () => getProvider('catbox').extract(res(200, 'uploads are temporarily disabled'), ctx()),
    (error: unknown) => error instanceof UploadError && error.hintKey === 'hint.catboxDisabled',
  );
});

test('uguu and imgur JSON extraction', () => {
  assert.equal(
    getProvider('uguu').extract(res(200, JSON.stringify({ files: [{ url: 'https://uguu.se/x.png' }] })), ctx()).url,
    'https://uguu.se/x.png',
  );
  assert.equal(
    getProvider('imgur').extract(res(200, JSON.stringify({ data: { link: 'https://i.imgur.com/x.png' } })), ctx()).url,
    'https://i.imgur.com/x.png',
  );
});

test('tmpfiles page URL is rewritten to direct download URL', () => {
  const json = JSON.stringify({ status: 'success', data: { url: 'https://tmpfiles.org/123/x.png' } });
  assert.equal(getProvider('tmpfiles').extract(res(200, json), ctx()).url, 'https://tmpfiles.org/dl/123/x.png');
});

test('SM.MS repeated image still yields a usable URL', () => {
  const json = JSON.stringify({ success: false, code: 'image_repeated', data: { url: 'https://sm.ms/x.png' } });
  assert.equal(getProvider('smms').extract(res(200, json), ctx()).url, 'https://sm.ms/x.png');
});

test('Github uses jsDelivr or raw URL based on setting', () => {
  const cfgCdn = defaultConfig();
  const cfgRaw = { ...defaultConfig(), settings: { ...defaultConfig().settings, githubCdn: false } };
  const withFields = (config: typeof cfgCdn) => setField(setField(config, 'github', 'owner', 'me'), 'github', 'repo', 'imgs');
  const json = JSON.stringify({ content: { html_url: 'https://github.com/me/imgs/blob/main/x.png' } });
  assert.match(getProvider('github').extract(res(200, json), ctx(withFields(cfgCdn))).url, /^https:\/\/cdn\.jsdelivr\.net\/gh\//);
  assert.match(getProvider('github').extract(res(200, json), ctx(withFields(cfgRaw))).url, /^https:\/\/raw\.githubusercontent\.com\//);
});

test('Qiniu response key overrides generated domain path', () => {
  let config = defaultConfig();
  config = setField(config, 'qiniu', 'domain', 'https://img.example.com');
  const json = JSON.stringify({ key: 'from/qiniu.png', hash: 'h' });
  assert.equal(
    getProvider('qiniu').extract(res(200, json), ctx(config)).url,
    'https://img.example.com/from/qiniu.png',
  );
});

test('checkProvider rejects disabled, missing credentials and oversize files', () => {
  const disabled = defaultConfig();
  disabled.enabled.imgur = false;
  assert.equal(checkProvider(disabled, 'imgur', 1)?.code, 'disabled');
  assert.equal(checkProvider(defaultConfig(), 'imgur', 1)?.code, 'config');
  assert.equal(checkProvider(defaultConfig(), 'uguu', 200 * 1024 * 1024)?.code, 'too_large');
  assert.equal(checkProvider(defaultConfig(), 'uguu', 1024), null);
});
