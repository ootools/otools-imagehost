import type { PreparedRequest, UploadContext } from '../types.ts';
import { getCredential, getField } from '../config.ts';
import { hexSha1, hex, hmacSha1, utf8 } from './crypto.ts';
import { objectKey } from './oss.ts';

export interface CosSignResult {
  keyTime: string;
  authorization: string;
  httpString: string;
  stringToSign: string;
}

/** 腾讯云 COS 签名 v5（HMAC-SHA1 链，只签 host）。 */
export function signCos(
  secretId: string,
  secretKey: string,
  host: string,
  key: string,
  now: Date,
): CosSignResult {
  const seconds = Math.floor(now.getTime() / 1000);
  const keyTime = `${seconds - 60};${seconds + 600}`;
  const signKey = hex(hmacSha1(utf8(secretKey), keyTime));
  const httpString = `put\n/${key}\n\n${host}\n`;
  const stringToSign = `sha1\n${keyTime}\n${hexSha1(httpString)}\n`;
  const signature = hex(hmacSha1(signKey, stringToSign));
  const authorization = [
    'q-sign-algorithm=sha1',
    `q-ak=${secretId}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    'q-url-param-list=',
    `q-signature=${signature}`,
  ].join('&');
  return { keyTime, authorization, httpString, stringToSign };
}

function encodeKey(key: string): string {
  return key.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function cosHost(ctx: UploadContext): string {
  const bucket = getField(ctx.config, 'cos', 'bucket');
  const region = getField(ctx.config, 'cos', 'region');
  const endpoint = getField(ctx.config, 'cos', 'endpoint').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return endpoint || `${bucket}.cos.${region}.myqcloud.com`;
}

export function prepareCos(ctx: UploadContext): PreparedRequest {
  const secretId = getCredential(ctx.config, 'cos', 'secretId');
  const secretKey = getCredential(ctx.config, 'cos', 'secretKey');
  const bucket = getField(ctx.config, 'cos', 'bucket');
  if (!secretId || !secretKey || !bucket) throw new Error('COS credentials missing');

  const host = cosHost(ctx);
  const key = objectKey(ctx, getField(ctx.config, 'cos', 'pathPrefix'));
  const { authorization } = signCos(secretId, secretKey, host, key, ctx.now);
  return {
    method: 'PUT',
    url: `https://${host}/${encodeKey(key)}`,
    headers: [
      { key: 'Content-Type', value: ctx.file.mime || 'application/octet-stream' },
      { key: 'Authorization', value: authorization },
    ],
    bodyType: 'binary',
    body: ctx.file.bytes,
    timeoutSecs: 90,
  };
}

export function cosResultUrl(ctx: UploadContext): string {
  const host = cosHost(ctx);
  const key = objectKey(ctx, getField(ctx.config, 'cos', 'pathPrefix'));
  const domain = getField(ctx.config, 'cos', 'domain') || `https://${host}`;
  return `${domain.replace(/\/$/, '')}/${encodeKey(key)}`;
}
