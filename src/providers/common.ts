import type { Header, HttpResult, PreparedFile, PreparedRequest } from '../types.ts';
import { UploadError } from '../types.ts';
import { buildMultipart } from '../multipart.ts';

export function multipartPrepareWithName(
  url: string,
  fileField: string,
  fields: Array<{ name: string; value: string }>,
  file: PreparedFile,
  extraHeaders: Header[] = [],
): PreparedRequest {
  const multipart = buildMultipart(fields, [
    { name: fileField, filename: file.name, contentType: file.mime, bytes: file.bytes },
  ]);
  return {
    method: 'POST',
    url,
    headers: [{ key: 'Content-Type', value: multipart.contentType }, ...extraHeaders],
    bodyType: 'binary',
    body: multipart.body,
    timeoutSecs: 90,
  };
}

export function assertHttpOk(result: HttpResult): void {
  if (result.status < 200 || result.status >= 300) {
    throw new UploadError('http', 'error.http', `HTTP ${result.status}`, result.status);
  }
}

export function parseJson(result: HttpResult): Record<string, unknown> {
  assertHttpOk(result);
  try {
    const parsed = JSON.parse(result.text ?? '') as unknown;
    if (!parsed || typeof parsed !== 'object') throw new Error('not object');
    return parsed as Record<string, unknown>;
  } catch {
    throw new UploadError('parse', 'error.parse', 'Invalid JSON response');
  }
}

export function requireUrl(value: unknown, hintKey = 'hint.invalidResponse'): string {
  if (typeof value !== 'string') throw new UploadError('parse', hintKey, 'Missing URL in response');
  const trimmed = value.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    throw new UploadError('parse', hintKey, `Invalid URL: ${trimmed.slice(0, 80)}`);
  }
  return trimmed;
}

export function requireString(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new UploadError('parse', 'hint.invalidResponse', 'Missing string field');
  }
  return value.trim();
}
