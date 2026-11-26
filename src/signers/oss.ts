import type { PreparedRequest, UploadContext } from '../types.ts';
import { getCredential, getField } from '../config.ts';
import { bytesToBase64, hmacSha1, rfc1123Gmt, utf8 } from './crypto.ts';

/** 阿里云 OSS V1 签名：VERB\nContent-MD5\nContent-Type\nDate\nCanonicalizedOSSHeadersCanonicalizedResource */
export function ossStringToSign(contentType: string, date: string, bucket: string, key: string): string {
  return `PUT\n\n${contentType}\n${date}\n/${bucket}/${key}`;
}

export function ossAuthorization(accessKey: string, secretKey: string, stringToSign: string): string {
  const signature = bytesToBase64(hmacSha1(utf8(secretKey), utf8(stringToSign)));
  return `OSS ${accessKey}:${signature}`;
}

export function objectKey(ctx: UploadContext, prefix: string): string {
  // 文件名规则已在 prepareFile 阶段统一应用，这里只做对象前缀拼接。
  const name = ctx.file.name;
  const cleanPrefix = prefix.replace(/^\/+|\/+$/g, '');
  return cleanPrefix ? `${cleanPrefix}/${name}` : name;
}

function encodeKey(key: string): string {
  return key.split('/').map((part) => encodeURIComponent(part)).join('/');
}

export function prepareOss(ctx: UploadContext): PreparedRequest {
  const accessKey = getCredential(ctx.config, 'oss', 'accessKey');
  const secretKey = getCredential(ctx.config, 'oss', 'secretKey');
  if (!accessKey || !secretKey) throw new Error('OSS credentials missing');
  const bucket = getField(ctx.config, 'oss', 'bucket');
  const endpoint = getField(ctx.config, 'oss', 'endpoint').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!bucket || !endpoint) throw new Error('OSS bucket/endpoint missing');

  const key = objectKey(ctx, getField(ctx.config, 'oss', 'pathPrefix'));
  const contentType = ctx.file.mime || 'application/octet-stream';
  const date = rfc1123Gmt(ctx.now);
  const authorization = ossAuthorization(accessKey, secretKey, ossStringToSign(contentType, date, bucket, key));
  return {
    method: 'PUT',
    url: `https://${bucket}.${endpoint}/${encodeKey(key)}`,
    headers: [
      { key: 'Content-Type', value: contentType },
      { key: 'Date', value: date },
      { key: 'Authorization', value: authorization },
    ],
    bodyType: 'binary',
    body: ctx.file.bytes,
    timeoutSecs: 90,
  };
}

export function ossResultUrl(ctx: UploadContext): string {
  const bucket = getField(ctx.config, 'oss', 'bucket');
  const endpoint = getField(ctx.config, 'oss', 'endpoint').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const domain = getField(ctx.config, 'oss', 'domain') || `https://${bucket}.${endpoint}`;
  const key = objectKey(ctx, getField(ctx.config, 'oss', 'pathPrefix'));
  return `${domain.replace(/\/$/, '')}/${encodeKey(key)}`;
}
