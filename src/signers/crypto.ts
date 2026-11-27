/**
 * 纯 JS 哈希 / HMAC 工具。
 *
 * 插件 webview 以 `otools-plugin://localhost/...` 自定义协议加载，secure-context
 * 并不确定，因此不依赖 WebCrypto（crypto.subtle）；统一用 @noble/hashes。
 * 这些函数同时可在 Node 22 下被单测直接调用。
 */
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hmac } from '@noble/hashes/hmac.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export type BytesInput = string | Uint8Array;

export function toBytes(value: BytesInput): Uint8Array {
  return typeof value === 'string' ? utf8ToBytes(value) : value;
}

export const utf8 = utf8ToBytes;
export const hex = bytesToHex;
export const sha1Bytes = sha1;
export const sha256Bytes = sha256;

export function hmacSha1(key: BytesInput, data: BytesInput): Uint8Array {
  return hmac(sha1, toBytes(key), toBytes(data));
}

export function hmacSha256(key: BytesInput, data: BytesInput): Uint8Array {
  return hmac(sha256, toBytes(key), toBytes(data));
}

export function hexSha1(data: BytesInput): string {
  return bytesToHex(sha1(toBytes(data)));
}

export function hexSha256(data: BytesInput): string {
  return bytesToHex(sha256(toBytes(data)));
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * 分块编码，避免 String.fromCharCode(...hugeArray) 的调用栈溢出。
 * chunk 必须是 3 的倍数：base64 每 3 字节编码为 4 字符，若分块边界切断 3 字节组，
 * 每块会各自补 '='，拼接后字符串中间出现 padding，宿主 BASE64_STANDARD.decode()
 * 严格解码会报 "Invalid symbol"（大图 >32KB 必现）。
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  // 49152 = 3 × 16384，是 3 的倍数且接近原 32KB 分块；只有最后一块可能带尾部 padding。
  const chunk = 0xC000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    let binary = '';
    for (let j = 0; j < slice.length; j += 1) binary += String.fromCharCode(slice[j]!);
    out += btoaLike(binary);
  }
  return out;
}

function btoaLike(binary: string): string {
  if (typeof btoa === 'function') return btoa(binary);
  // Node 兼容（测试环境）：Buffer 在浏览器打包时不会被引用到，因为分支不可达。
  return Buffer.from(binary, 'binary').toString('base64');
}

export function base64ToBytes(value: string): Uint8Array {
  let text = value.trim().replace(/[\r\n\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (text.length % 4 !== 0) text += '=';
  const binary = typeof atob === 'function' ? atob(text) : Buffer.from(text, 'base64').toString('binary');
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function base64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function rfc1123Gmt(date: Date): string {
  return date.toUTCString();
}

/** S3 URI 编码：保留未保留字符与 `/`，其余百分号编码（UTF-8）。 */
export function s3UriEncode(value: string, keepSlash = true): string {
  let out = '';
  for (const byte of utf8(value)) {
    const char = String.fromCharCode(byte);
    if (/[A-Za-z0-9\-_.~]/.test(char) || (keepSlash && char === '/')) out += char;
    else out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

export function encodeRFC3986(value: string): string {
  return s3UriEncode(value, false);
}

export { BASE64_CHARS };
