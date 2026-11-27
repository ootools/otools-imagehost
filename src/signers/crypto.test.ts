import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  base64ToBytes,
  base64Url,
  bytesToBase64,
  hex,
  hexSha256,
  hmacSha1,
  hmacSha256,
  s3UriEncode,
  utf8,
} from './crypto.ts';

test('HMAC-SHA1 RFC 2202 vector', () => {
  assert.equal(
    hex(hmacSha1('key', 'The quick brown fox jumps over the lazy dog')),
    'de7c9b85b8b78aa6bc8a7a36f70a90701c9db4d9',
  );
});

test('HMAC-SHA256 RFC 4231 vector (node reference)', () => {
  const key = new Uint8Array(20).fill(0x0b);
  const expected = createHmac('sha256', key).update('Hi There').digest('hex');
  assert.equal(hex(hmacSha256(key, 'Hi There')), expected);
});

test('SHA-256 "abc"', () => {
  assert.equal(
    hexSha256('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('base64 roundtrip with binary bytes', () => {
  const bytes = new Uint8Array([0, 1, 2, 253, 254, 255, 0x0d, 0x0a]);
  const encoded = bytesToBase64(bytes);
  assert.equal(encoded, 'AAEC/f7/DQo=');
  assert.deepEqual(Array.from(base64ToBytes(encoded)), Array.from(bytes));
});

test('bytesToBase64 has no mid-block padding across chunk boundaries', () => {
  // 宿主用严格的 BASE64_STANDARD.decode()，字符串中间出现 '=' 会报 Invalid symbol。
  // 以 Node Buffer 的标准 base64（无中间 padding）为权威参考。
  for (const size of [1, 2, 3, 100, 32766, 32767, 32768, 49152, 49153, 65536, 200000]) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) bytes[i] = (i * 37 + 11) & 0xff;
    const encoded = bytesToBase64(bytes);
    assert.equal(encoded, Buffer.from(bytes).toString('base64'), `size=${size}`);
    // padding 只允许出现在末尾，且总长度必为 4 的倍数。
    assert.equal(encoded.length % 4, 0, `length multiple of 4, size=${size}`);
    const body = encoded.replace(/=+$/, '');
    assert.equal(body.includes('='), false, `no padding inside, size=${size}`);
  }
});

test('base64Url strips padding and uses URL-safe alphabet', () => {
  assert.equal(base64Url(utf8('?>>')), 'Pz4-');
});

test('s3UriEncode keeps slashes and encodes spaces/unicode', () => {
  assert.equal(s3UriEncode('a b/你好'), 'a%20b/%E4%BD%A0%E5%A5%BD');
  assert.equal(s3UriEncode('a/b', false), 'a%2Fb');
});
