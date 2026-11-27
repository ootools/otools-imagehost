import { invoke, invokeTauri } from 'otools-plugin-sdk/runtime';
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

/** 依赖注入点：真实运行使用 SDK 的 invoke / invokeTauri 与全局 fetch，测试可替换。 */
export interface HostTransportDeps {
  invoke?: (command: string, payload?: Record<string, unknown>) => Promise<unknown>;
  invokeTauri?: (command: string, payload?: unknown) => Promise<unknown>;
  fetcher?: typeof fetch;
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

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** 宿主已收到请求、但传输失败（网络 / 代理 / DNS / 超时）。 */
function isNetworkError(text: string): boolean {
  return /请求失败|读取响应失败|初始化 HTTP 客户端失败|URL |代理|proxy|timeout|timed out|connect|dns|network|连接|超时|无法解析|failed to fetch|cors|fetch failed/i.test(
    text,
  );
}

function buildHostRequest(request: PreparedRequest) {
  const body =
    request.bodyType === 'binary'
      ? bytesToBase64(request.body as Uint8Array)
      : typeof request.body === 'string'
        ? request.body
        : '';
  return {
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
  };
}

function decodeHostResponse(response: HostHttpResponse | null | undefined): HttpResult {
  if (!response || !Number(response.status)) {
    throw new Error('宿主 HTTP 返回空响应');
  }
  const text = response.body_text ?? decodeBase64Utf8(response.body_base64);
  return {
    status: Number(response.status),
    text,
    bodyBase64: String(response.body_base64 ?? ''),
    headers: toHeaderRecord(response.headers),
    contentType: String(response.content_type ?? ''),
    finalUrl: response.final_url,
  };
}

/**
 * 宿主 HTTP，按优先级依次尝试三条通道：
 *   1) window.otools.invoke —— 宿主分流，自动走系统代理（首选）；
 *   2) invokeTauri          —— 直连 Tauri，老宿主没有 otools.invoke 时兜底；
 *   3) 浏览器 fetch         —— 纯浏览器预览 / 前两条都不可用时兜底（对有 CORS 的图床有效）。
 * 只有三条全失败才抛错；错误按真实原因归类，detail 保留每一条的失败原因。
 */
export function createHostTransport(deps: HostTransportDeps = {}): Transport {
  const doInvoke = deps.invoke ?? invoke;
  const doInvokeTauri = deps.invokeTauri ?? invokeTauri;
  const browser = createBrowserTransport(deps.fetcher);

  return {
    async send(request) {
      const payload = { request: buildHostRequest(request) };
      const failures: string[] = [];
      // 归类只依据宿主两条通道的真实错误：浏览器 fetch 在 webview 里失败（无 CORS）是常态，不参与判定。
      const hostErrors: string[] = [];

      try {
        return decodeHostResponse((await doInvoke('otools_host_http_send', payload)) as HostHttpResponse);
      } catch (error) {
        const text = errorText(error);
        failures.push(`宿主通道: ${text}`);
        hostErrors.push(text);
      }

      try {
        return decodeHostResponse((await doInvokeTauri('otools_host_http_send', payload)) as HostHttpResponse);
      } catch (error) {
        const text = errorText(error);
        failures.push(`Tauri 通道: ${text}`);
        hostErrors.push(text);
      }

      try {
        return await browser.send(request);
      } catch (error) {
        failures.push(`浏览器通道: ${errorText(error)}`);
      }

      const detail = failures.join(' | ').slice(0, 300);
      const network = hostErrors.some((line) => isNetworkError(line));
      throw network
        ? new UploadError('network', 'error.network', detail)
        : new UploadError('host_http_unavailable', 'error.host_http_unavailable', detail);
    },
  };
}

/** DEV / 浏览器预览回退；生产环境经 createHostTransport 内部也会尝试 fetch。 */
export function createBrowserTransport(fetcher: typeof fetch = fetch): Transport {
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
      const response = await fetcher(request.url, init);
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
  return Boolean((window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

/** 生产与 DEV 统一走多通道 host transport；mock 由调用方显式传入。 */
export function createDefaultTransport(resolveMock?: MockResolver): Transport {
  if (resolveMock) return createMockTransport(resolveMock);
  return createHostTransport();
}
