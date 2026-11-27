import assert from 'node:assert/strict';
import test from 'node:test';
import { createHostTransport } from './transport.ts';
import type { PreparedRequest } from './types.ts';
import { UploadError } from './types.ts';

const request: PreparedRequest = {
  method: 'POST',
  url: 'https://catbox.moe/user/api.php',
  headers: [{ key: 'content-type', value: 'application/octet-stream' }],
  bodyType: 'none',
  body: '',
};

function okResponse(status = 200, body = 'https://catbox.moe/abc.png') {
  return {
    status,
    status_text: 'OK',
    headers: [{ key: 'content-type', value: 'text/plain' }],
    cookies: [],
    elapsed_ms: 1,
    content_type: 'text/plain',
    size: body.length,
    body_text: body,
    body_base64: '',
    is_image: false,
    file_name: '',
    final_url: '',
  };
}

test('宿主 invoke 成功时直接使用，不触发后续通道', async () => {
  let tauriCalls = 0;
  let fetchCalls = 0;
  const transport = createHostTransport({
    invoke: async () => okResponse(200, 'https://catbox.moe/from-host.png'),
    invokeTauri: async () => {
      tauriCalls += 1;
      return okResponse();
    },
    fetcher: (async () => {
      fetchCalls += 1;
      throw new Error('should not fetch');
    }) as typeof fetch,
  });
  const result = await transport.send(request);
  assert.equal(result.status, 200);
  assert.equal(result.text, 'https://catbox.moe/from-host.png');
  assert.equal(tauriCalls, 0);
  assert.equal(fetchCalls, 0);
});

test('宿主 invoke 不可用（apiVersion<2）时回退 Tauri 通道', async () => {
  let tauriCalls = 0;
  const transport = createHostTransport({
    invoke: async () => {
      throw new Error('宿主未提供 otools.invoke（需要 apiVersion >= 2）');
    },
    invokeTauri: async () => {
      tauriCalls += 1;
      return okResponse(200, 'https://catbox.moe/from-tauri.png');
    },
    fetcher: (async () => {
      throw new Error('should not fetch');
    }) as typeof fetch,
  });
  const result = await transport.send(request);
  assert.equal(tauriCalls, 1);
  assert.equal(result.text, 'https://catbox.moe/from-tauri.png');
});

test('两条宿主通道都不可用时回退浏览器 fetch', async () => {
  let fetchCalls = 0;
  const transport = createHostTransport({
    invoke: async () => {
      throw new Error('Host bridge runtime unavailable');
    },
    invokeTauri: async () => {
      throw new Error('Tauri runtime is unavailable');
    },
    fetcher: (async () =>
      new Response('https://catbox.moe/from-fetch.png', {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      })) as typeof fetch,
  });
  const result = await transport.send(request);
  assert.equal(fetchCalls, 0);
  assert.equal(result.status, 200);
  assert.match(result.text ?? '', /from-fetch/);
});

test('三通道全失败且为桥级错误时归为 host_http_unavailable 并保留 detail', async () => {
  const transport = createHostTransport({
    invoke: async () => {
      throw new Error('宿主未提供 otools.invoke（需要 apiVersion >= 2）');
    },
    invokeTauri: async () => {
      throw new Error('command not found: otools_host_http_send');
    },
    fetcher: (async () => {
      throw new Error('Failed to fetch');
    }) as typeof fetch,
  });
  await assert.rejects(
    () => transport.send(request),
    (error: unknown) => {
      assert.ok(error instanceof UploadError);
      assert.equal(error.code, 'host_http_unavailable');
      assert.equal(error.hintKey, 'error.host_http_unavailable');
      assert.match(error.message, /apiVersion >= 2/);
      assert.match(error.message, /command not found/);
      return true;
    },
  );
});

test('宿主网络失败归为 network 并保留真实原因', async () => {
  const transport = createHostTransport({
    invoke: async () => {
      throw new Error('请求失败: 代理连接超时');
    },
    invokeTauri: async () => {
      throw new Error('请求失败: 代理连接超时');
    },
    fetcher: (async () => {
      throw new Error('Failed to fetch');
    }) as typeof fetch,
  });
  await assert.rejects(
    () => transport.send(request),
    (error: unknown) => {
      assert.ok(error instanceof UploadError);
      assert.equal(error.code, 'network');
      assert.equal(error.hintKey, 'error.network');
      assert.match(error.message, /代理连接超时/);
      return true;
    },
  );
});

test('宿主返回空响应时继续尝试其它通道', async () => {
  let tauriCalls = 0;
  const transport = createHostTransport({
    invoke: async () => undefined,
    invokeTauri: async () => {
      tauriCalls += 1;
      return okResponse(200, 'https://catbox.moe/recovered.png');
    },
    fetcher: (async () => {
      throw new Error('should not fetch');
    }) as typeof fetch,
  });
  const result = await transport.send(request);
  assert.equal(tauriCalls, 1);
  assert.equal(result.text, 'https://catbox.moe/recovered.png');
});
