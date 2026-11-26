import type { PreparedFile, PluginSettings } from './types.ts';
import { applyFilenameRule } from './filename.ts';

export interface PreparedImage {
  file: PreparedFile;
  warningKey?: string;
}

const ANIMATED = /gif|avif/i;

export function shouldCompress(file: File, settings: PluginSettings): boolean {
  if (!settings.format || file.type.startsWith('image/') === false) return false;
  if (ANIMATED.test(file.type) || /gif|avif/i.test(file.name)) return false;
  return settings.format === 'webp' || settings.maxDimension > 0;
}

async function readBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

async function encodeImage(file: File, settings: PluginSettings): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, settings.maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, width, height);
    const mime = settings.format === 'webp' ? 'image/webp' : file.type || 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, settings.quality));
    if (!blob || (settings.format === 'webp' && blob.type !== 'image/webp')) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

/** 读取、可选压缩、统一改名。压缩失败时保留原图并给出提示。 */
export async function prepareFile(
  file: File,
  settings: PluginSettings,
  options: { compress: boolean; now: Date; index: number },
): Promise<PreparedImage> {
  const originalBytes = await readBytes(file);
  let bytes = originalBytes;
  let mime = file.type || 'application/octet-stream';
  let warningKey: string | undefined;
  let name = file.name;

  if (options.compress && shouldCompress(file, settings)) {
    const encoded = await encodeImage(file, settings);
    if (encoded) {
      bytes = encoded.bytes;
      mime = encoded.mime;
      if (settings.format === 'webp') name = name.replace(/\.[^.]+$/, '') + '.webp';
    } else {
      warningKey = 'hint.compressFallback';
    }
  }

  name = applyFilenameRule(settings.filenameRule, {
    name,
    bytes,
    mime,
    now: options.now,
    index: options.index,
  });
  return {
    file: { name, mime, bytes, size: bytes.length, originalBytes },
    warningKey,
  };
}
