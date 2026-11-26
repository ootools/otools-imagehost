import { hex, sha256Bytes } from './signers/crypto.ts';

export interface FilenameContext {
  name: string;
  bytes: Uint8Array;
  mime: string;
  now: Date;
  index: number;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function sanitizeBase(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .trim();
  return cleaned || 'image';
}

export function extensionOf(name: string, mime: string): string {
  const fromName = /\.([\w]{1,8})$/.exec(name)?.[1];
  if (fromName) return fromName.toLowerCase();
  const fromMime = /image\/([a-z0-9+.]+)/i.exec(mime)?.[1]?.replace('jpeg', 'jpg');
  return fromMime ? fromMime.toLowerCase() : 'png';
}

/** 生成安全的对象名/文件名；支持 {name} {ext} {yyyyMMddHHmmss} {hash6} {index} 及分段日期 token。 */
export function applyFilenameRule(rule: string, ctx: FilenameContext): string {
  const d = ctx.now;
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const hash6 = hex(sha256Bytes(ctx.bytes)).slice(0, 6);
  const ext = extensionOf(ctx.name, ctx.mime);
  const base = ctx.name.replace(/\.[^.]+$/, '') || 'image';
  const tokens: Record<string, string> = {
    name: base,
    ext,
    yyyy: String(d.getFullYear()),
    MM: pad(d.getMonth() + 1),
    dd: pad(d.getDate()),
    HH: pad(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds()),
    yyyyMMddHHmmss: stamp,
    hash6,
    index: String(ctx.index + 1),
  };
  const raw = (rule || '{name}-{yyyyMMddHHmmss}').replace(/\{(\w+)\}/g, (match, key: string) =>
    key in tokens ? tokens[key]! : match,
  );
  const safe = sanitizeBase(raw);
  return /\.[A-Za-z0-9]{1,8}$/.test(safe) ? safe : `${safe}.${ext}`;
}
