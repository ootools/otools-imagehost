import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { amzDateTime, buildCanonicalRequest, signS3, type S3SignOptions } from './s3.ts';

function refHash(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

/** 独立参考实现（node:crypto），用于交叉校验，不复用被测代码。 */
function refSign(opts: S3SignOptions): string {
  const headers: Array<[string, string]> = [
    ['host', opts.host],
    ['x-amz-content-sha256', opts.payloadHash],
    ['x-amz-date', opts.amzDate],
  ];
  if (opts.sessionToken) headers.push(['x-amz-security-token', opts.sessionToken]);
  headers.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalHeaders = headers.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headers.map(([k]) => k).join(';');
  const canonicalRequest = [opts.method.toUpperCase(), opts.canonicalUri, '', canonicalHeaders, signedHeaders, opts.payloadHash].join('\n');
  const dateStamp = opts.amzDate.slice(0, 8);
  const scope = `${dateStamp}/${opts.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', opts.amzDate, scope, refHash(canonicalRequest)].join('\n');
  const kDate = createHmac('sha256', `AWS4${opts.secretKey}`).update(dateStamp).digest();
  const kRegion = createHmac('sha256', kDate).update(opts.region).digest();
  const kService = createHmac('sha256', kRegion).update('s3').digest();
  const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  return `AWS4-HMAC-SHA256 Credential=${opts.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

const options: S3SignOptions = {
  method: 'PUT',
  canonicalUri: '/images/2026/11/photo%20one.png',
  host: 'examplebucket.s3.us-east-1.amazonaws.com',
  region: 'us-east-1',
  accessKey: 'AKIDEXAMPLE',
  secretKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
  payloadHash: refHash('image bytes'),
  amzDate: '20150830T123600Z',
};

test('SigV4 authorization matches independent node:crypto implementation', () => {
  assert.equal(signS3(options).authorization, refSign(options));
});

test('session token is added to signed headers', () => {
  const withToken = { ...options, sessionToken: 'session-token' };
  assert.equal(signS3(withToken).authorization, refSign(withToken));
  assert.match(signS3(withToken).signedHeaders, /x-amz-security-token$/);
});

test('canonical request shape', () => {
  const { canonicalRequest } = buildCanonicalRequest(options);
  const lines = canonicalRequest.split('\n');
  assert.equal(lines[0], 'PUT');
  assert.equal(lines[1], options.canonicalUri);
  assert.equal(lines[2], '');
  assert.match(lines[3], /^host:examplebucket/);
  assert.equal(lines[lines.length - 2], 'host;x-amz-content-sha256;x-amz-date');
  assert.equal(lines[lines.length - 1], options.payloadHash);
});

test('amzDateTime format', () => {
  assert.equal(amzDateTime(new Date('2015-08-30T12:36:00Z')), '20150830T123600Z');
});
