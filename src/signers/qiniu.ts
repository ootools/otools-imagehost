import type { PreparedRequest, UploadContext } from '../types.ts';
import { getCredential, getField } from '../config.ts';
import { buildMultipart } from '../multipart.ts';
import { base64Url, hex, hmacSha1, utf8 } from './crypto.ts';
import { objectKey } from './oss.ts';

export function qiniuPolicy(bucket: string, now: Date, ttlSeconds = 3600): string {
  return base64Url(utf8(JSON.stringify({ scope: bucket, deadline: Math.floor(now.getTime() / 1000) + ttlSeconds })));
}

export function qiniuToken(accessKey: string, secretKey: string, encodedPolicy: string): string {
  return `${accessKey}:${hex(hmacSha1(utf8(secretKey), encodedPolicy))}:${encodedPolicy}`;
}

export function prepareQiniu(ctx: UploadContext): PreparedRequest {
  const accessKey = getCredential(ctx.config, 'qiniu', 'accessKey');
  const secretKey = getCredential(ctx.config, 'qiniu', 'secretKey');
  const bucket = getField(ctx.config, 'qiniu', 'bucket');
  const domain = getField(ctx.config, 'qiniu', 'domain');
  if (!accessKey || !secretKey || !bucket || !domain) throw new Error('Qiniu credentials missing');

  const key = objectKey(ctx, getField(ctx.config, 'qiniu', 'pathPrefix'));
  const token = qiniuToken(accessKey, secretKey, qiniuPolicy(bucket, ctx.now));
  const uploadHost = getField(ctx.config, 'qiniu', 'uploadHost') || 'https://upload.qiniup.com';
  const multipart = buildMultipart(
    [
      { name: 'token', value: token },
      { name: 'key', value: key },
    ],
    [{ name: 'file', filename: ctx.file.name, contentType: ctx.file.mime, bytes: ctx.file.bytes }],
  );
  return {
    method: 'POST',
    url: uploadHost,
    headers: [{ key: 'Content-Type', value: multipart.contentType }],
    bodyType: 'binary',
    body: multipart.body,
    timeoutSecs: 90,
  };
}

export function qiniuResultUrl(ctx: UploadContext, uploadedKey?: string): string {
  const domain = getField(ctx.config, 'qiniu', 'domain').replace(/\/$/, '');
  const key = uploadedKey || objectKey(ctx, getField(ctx.config, 'qiniu', 'pathPrefix'));
  return `${domain}/${key.split('/').map((part) => encodeURIComponent(part)).join('/')}`;
}
