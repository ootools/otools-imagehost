/** 手动构造 multipart/form-data 字节体；二进制内容绝不经过字符串拼接。 */
export interface MultipartField {
  name: string;
  value: string;
}

export interface MultipartFile {
  name: string;
  filename: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface MultipartBody {
  boundary: string;
  contentType: string;
  body: Uint8Array;
}

const encoder = new TextEncoder();

function sanitize(value: string): string {
  return value.replace(/["\r\n\\]/g, '_');
}

function newBoundary(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `----otools-imagehost-${Date.now().toString(36)}-${rand}`;
}

export function buildMultipart(
  fields: MultipartField[],
  files: MultipartFile[],
  boundary = newBoundary(),
): MultipartBody {
  const chunks: Uint8Array[] = [];
  const text = (value: string) => chunks.push(encoder.encode(value));
  const bytes = (value: Uint8Array) => chunks.push(value);

  for (const field of fields) {
    text(`--${boundary}\r\n`);
    text(`Content-Disposition: form-data; name="${sanitize(field.name)}"\r\n\r\n`);
    text(field.value);
    text('\r\n');
  }
  for (const file of files) {
    text(`--${boundary}\r\n`);
    text(
      `Content-Disposition: form-data; name="${sanitize(file.name)}"; filename="${sanitize(file.filename)}"\r\n`,
    );
    text(`Content-Type: ${file.contentType || 'application/octet-stream'}\r\n\r\n`);
    bytes(file.bytes);
    text('\r\n');
  }
  text(`--${boundary}--\r\n`);

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return { boundary, contentType: `multipart/form-data; boundary=${boundary}`, body };
}
