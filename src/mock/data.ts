import type { HttpResult } from '../types.ts';
import type { MockResolver } from '../transport.ts';
import type { ProviderId } from '../types.ts';

const MOCK_IMAGE = 'https://files.catbox.moe/m0ck01.png';

function result(status: number, text: string, contentType = 'text/plain'): HttpResult {
  return { status, text, bodyBase64: '', headers: { 'content-type': contentType }, contentType };
}

export function providerFromUrl(url: string): ProviderId | null {
  if (url.includes('litterbox.catbox.moe')) return 'litterbox';
  if (url.includes('catbox.moe')) return 'catbox';
  if (url.includes('uguu.se')) return 'uguu';
  if (url.includes('tmpfiles.org')) return 'tmpfiles';
  if (url.includes('temp.sh')) return 'tempsh';
  if (url.includes('x0.at')) return 'x0at';
  if (url.includes('api.imgur.com')) return 'imgur';
  if (url.includes('sm.ms')) return 'smms';
  if (url.includes('api.github.com')) return 'github';
  if (url.includes('qiniup.com') || url.includes('qiniu.com')) return 'qiniu';
  if (url.includes('aliyuncs.com')) return 'oss';
  if (url.includes('myqcloud.com')) return 'cos';
  if (url.includes('amazonaws.com') || url.includes('r2.cloudflarestorage.com') || url.includes('minio')) return 's3';
  return null;
}

export function resolveMock(url: string, fail?: string): HttpResult | null {
  const id = providerFromUrl(url);
  if (!id) return null;
  if (fail === id) {
    if (id === 'catbox') return result(200, 'uploads are temporarily disabled', 'text/html');
    return result(403, `mock failure for ${id}`, 'text/plain');
  }
  switch (id) {
    case 'catbox':
    case 'litterbox':
    case 'tempsh':
    case 'x0at':
      return result(200, MOCK_IMAGE);
    case 'uguu':
      return result(200, JSON.stringify({ success: true, files: [{ url: MOCK_IMAGE }] }), 'application/json');
    case 'tmpfiles':
      return result(200, JSON.stringify({ status: 'success', data: { url: 'https://tmpfiles.org/12345/mock.png' } }), 'application/json');
    case 'imgur':
      return result(200, JSON.stringify({ data: { link: MOCK_IMAGE } }), 'application/json');
    case 'smms':
      return result(200, JSON.stringify({ success: false, code: 'image_repeated', data: { url: MOCK_IMAGE } }), 'application/json');
    case 'github':
      return result(200, JSON.stringify({ content: { html_url: 'https://github.com/mock/repo/blob/main/2026/11/mock.png' } }), 'application/json');
    case 'qiniu':
      return result(200, JSON.stringify({ key: 'mock/key.png', hash: 'mockhash' }), 'application/json');
    case 'oss':
    case 'cos':
    case 's3':
      return result(200, '');
    default:
      return null;
  }
}

export function mockResolverFromLocation(): MockResolver {
  const params = new URLSearchParams(
    typeof window === 'undefined' ? '' : window.location.search,
  );
  const fail = params.get('fail') ?? undefined;
  return (request) => resolveMock(request.url, fail);
}
