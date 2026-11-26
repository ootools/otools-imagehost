import type { PreparedRequest, UploadContext } from '../types.ts';
import { getCredential, getField } from '../config.ts';
import {
  hex,
  hexSha256,
  hmacSha256,
  s3UriEncode,
  utf8,
} from './crypto.ts';
import { objectKey } from './oss.ts';

export interface S3SignOptions {
  method: string;
  canonicalUri: string;
  host: string;
  region: string;
  accessKey: string;
  secretKey: string;
  payloadHash: string;
  amzDate: string;
  sessionToken?: string;
}

export interface S3SignedRequest {
  authorization: string;
  amzDate: string;
  canonicalRequest: string;
  stringToSign: string;
  signedHeaders: string;
}

export function amzDateTime(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildCanonicalRequest(options: S3SignOptions): { canonicalRequest: string; signedHeaders: string } {
  const headers: Array<[string, string]> = [
    ['host', options.host],
    ['x-amz-content-sha256', options.payloadHash],
    ['x-amz-date', options.amzDate],
  ];
  if (options.sessionToken) headers.push(['x-amz-security-token', options.sessionToken]);
  headers.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalHeaders = headers.map(([key, value]) => `${key}:${value}\n`).join('');
  const signedHeaders = headers.map(([key]) => key).join(';');
  const canonicalRequest = [
    options.method.toUpperCase(),
    options.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    options.payloadHash,
  ].join('\n');
  return { canonicalRequest, signedHeaders };
}

/** AWS Signature V4。 */
export function signS3(options: S3SignOptions): S3SignedRequest {
  const { canonicalRequest, signedHeaders } = buildCanonicalRequest(options);
  const dateStamp = options.amzDate.slice(0, 8);
  const scope = `${dateStamp}/${options.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    options.amzDate,
    scope,
    hexSha256(canonicalRequest),
  ].join('\n');
  const kDate = hmacSha256(utf8(`AWS4${options.secretKey}`), dateStamp);
  const kRegion = hmacSha256(kDate, options.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hex(hmacSha256(kSigning, stringToSign));
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${options.accessKey}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { authorization, amzDate: options.amzDate, canonicalRequest, stringToSign, signedHeaders };
}

function s3Endpoint(ctx: UploadContext): string {
  return getField(ctx.config, 's3', 'endpoint')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
}

function s3Key(ctx: UploadContext): string {
  return objectKey(ctx, getField(ctx.config, 's3', 'pathPrefix'));
}

function encodePath(path: string): string {
  return path.split('/').map((part) => s3UriEncode(part, false)).join('/');
}

export function prepareS3(ctx: UploadContext): PreparedRequest {
  const accessKey = getCredential(ctx.config, 's3', 'accessKey');
  const secretKey = getCredential(ctx.config, 's3', 'secretKey');
  const bucket = getField(ctx.config, 's3', 'bucket');
  const region = getField(ctx.config, 's3', 'region');
  const endpoint = s3Endpoint(ctx);
  if (!accessKey || !secretKey || !bucket || !region || !endpoint) throw new Error('S3 credentials missing');

  const pathStyle = ctx.config.fields.s3?.pathStyle === 'true';
  const key = s3Key(ctx);
  const encoded = encodePath(key);
  const url = pathStyle
    ? `https://${endpoint}/${bucket}/${encoded}`
    : `https://${bucket}.${endpoint}/${encoded}`;
  const host = new URL(url).host;
  const canonicalUri = pathStyle ? `/${bucket}/${encoded}` : `/${encoded}`;
  const amzDate = amzDateTime(ctx.now);
  const payloadHash = hexSha256(ctx.file.bytes);
  const sessionToken = getCredential(ctx.config, 's3', 'sessionToken') || undefined;
  const signed = signS3({
    method: 'PUT',
    canonicalUri,
    host,
    region,
    accessKey,
    secretKey,
    payloadHash,
    amzDate,
    sessionToken,
  });

  const headers = [
    { key: 'Content-Type', value: ctx.file.mime || 'application/octet-stream' },
    { key: 'x-amz-date', value: amzDate },
    { key: 'x-amz-content-sha256', value: payloadHash },
    { key: 'Authorization', value: signed.authorization },
  ];
  if (sessionToken) headers.push({ key: 'x-amz-security-token', value: sessionToken });
  return {
    method: 'PUT',
    url,
    headers,
    bodyType: 'binary',
    body: ctx.file.bytes,
    timeoutSecs: 90,
  };
}

export function s3ResultUrl(ctx: UploadContext): string {
  const bucket = getField(ctx.config, 's3', 'bucket');
  const endpoint = s3Endpoint(ctx);
  const domain = getField(ctx.config, 's3', 'domain') || `https://${bucket}.${endpoint}`;
  const encoded = encodePath(s3Key(ctx));
  return `${domain.replace(/\/$/, '')}/${encoded}`;
}
