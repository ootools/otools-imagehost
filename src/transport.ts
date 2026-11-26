import { invoke, isOtoolsPluginRuntime } from 'otools-plugin-sdk/runtime';
import type { Header, HttpResult, PreparedRequest } from './types.ts';
import { UploadError } from './types.ts';
import { base64ToBytes, bytesToBase64 } from './signers/crypto.ts';

export interface Transport {
  send(request: PreparedRequest): Promise<HttpResult>;
}

interface HostHttpResponse {
  status?: number;
  body_text?: string | null;
  body_base64?: string;
  headers?: Header[];
  content_type?: string;
  final_url?: string;
}

function toHeaderRecord(headers: Header[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const header of headers ?? []) {
    if (header?.key) out[header.key.toLowerCase()] = String(header.value ?? '');
  }
  return out;
}

function decodeBase64Utf8(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new TextDecoder().decode(base64ToBytes(value));
  } catch {
    return null;
  }
}

export function createHostTransport(): Transport {
  return {
    async send(request) {
      const body =
        request.bodyType === 'binary'
          ? bytesToBase64(request.body as Uint8Array)
          : typeof request.body === 'string'
            ? request.body
            : '';
      let response: HostHttpResponse;
      try {
        response = await invoke<HostHttpResponse>('otools_host_http_send', {
          request: {
            id: '',
            name: 'imagehost',
            method: request.method,
            url: request.url,
            headers: request.headers.map((header) => ({
              key: header.key,
              value: header.value,
              enabled: header.enabled !== false,
            })),
            cookies: [],
            params: [],
            body_type: request.bodyType,
            body,
            timeout_secs: request.timeoutSecs ?? 60,
            follow_redirects: true,
          },
        });
      } catch (error) {
        throw new UploadError(
          'host_http_unavailable',
          'error.host_http_unavailable',
          error instanceof Error ? error.message.slice(0, 160) : undefined,
        );
      }
      const text = response?.body_text ?? decodeBase64Utf8(response?.body_base64);
      return {
        status: Number(response?.status ?? 0),
        text,
        bodyBase64: String(response?.body_base64 ?? ''),
        headers: toHeaderRecord(response?.headers),
        contentType: String(response?.content_type ?? ''),
        finalUrl: response?.final_url,
      };
    },
  };
}

/** DEV / 浏览器预览回退；绝大多数图床无 CORS 头，生产环境必须走宿主 HTTP。 */
export function createBrowserTransport(): Transport {
  return {
    async send(request) {
      const headers = new Headers();
      for (const header of request.headers) {
        if (header.enabled !== false) headers.set(header.key, header.value);
      }
      const init: RequestInit = { method: request.method, headers };
      if (request.bodyType === 'binary') {
        const bytes = request.body as Uint8Array;
        init.body = new Blob([bytes.slice().buffer]);
      } else if (request.bodyType === 'json' && typeof request.body === 'string') {
        init.body = request.body;
      }
      const response = await fetch(request.url, init);
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const record: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        record[key.toLowerCase()] = value;
      });
      return {
        status: response.status,
        text: new TextDecoder().decode(bytes),
        bodyBase64: bytesToBase64(bytes),
        headers: record,
        contentType: response.headers.get('content-type') ?? '',
      };
    },
  };
}

export type MockResolver = (request: PreparedRequest) => HttpResult | null | Promise<HttpResult | null>;

export function createMockTransport(resolve: MockResolver): Transport {
  return {
    async send(request) {
      const result = await resolve(request);
      if (result) return result;
      return { status: 599, text: 'mock: no response', bodyBase64: '', headers: {}, contentType: '' };
    },
  };
}

export function canUseHostHttp(): boolean {
  if (typeof window === 'undefined') return false;
  const globals = window as unknown as { __TAURI_INTERNALS__?: unknown };
  return Boolean(globals.__TAURI_INTERNALS__) || isOtoolsPluginRuntime();
}

function isDev(): boolean {
  try {
    return Boolean(import.meta.env?.DEV);
  } catch {
    return false;
  }
}

/** 生产环境只用宿主 HTTP；DEV 下 invoke 失败时回退浏览器 fetch 以便调试。 */
export function createDefaultTransport(resolveMock?: MockResolver): Transport {
  if (resolveMock) return createMockTransport(resolveMock);
  const host = createHostTransport();
  if (!isDev()) return host;
  return {
    async send(request) {
      try {
        return await host.send(request);
      } catch (error) {
        console.warn('[imagehost] host http failed, falling back to fetch:', error);
        return createBrowserTransport().send(request);
      }
    },
  };
}
