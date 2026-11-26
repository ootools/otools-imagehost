import type { PluginConfig, ProviderId, UploadContext, UploadResult } from './types.ts';
import { UploadError } from './types.ts';
import { prepareFile } from './compression.ts';
import { getProvider, checkProvider } from './providers/index.ts';
import type { Transport } from './transport.ts';

export const MAX_IPC_BYTES = 20 * 1024 * 1024;

export interface UploadOneOptions {
  file: File;
  provider: ProviderId;
  config: PluginConfig;
  transport: Transport;
  now?: Date;
  index?: number;
  compress?: boolean;
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function uploadOne(options: UploadOneOptions): Promise<UploadResult> {
  const now = options.now ?? new Date();
  const prepared = await prepareFile(options.file, options.config.settings, {
    compress: options.compress !== false,
    now,
    index: options.index ?? 0,
  });
  const { file } = prepared;

  if (file.size > MAX_IPC_BYTES) {
    throw new UploadError('too_large', 'error.too_large', `File exceeds ${MAX_IPC_BYTES} bytes`);
  }
  const problem = checkProvider(options.config, options.provider, file.size);
  if (problem) throw problem;

  const ctx: UploadContext = { file, config: options.config, now, randomId: randomId() };
  const provider = getProvider(options.provider);
  const request = await provider.prepare(ctx);
  const response = await options.transport.send(request);
  const extracted = provider.extract(response, ctx);
  return {
    url: extracted.url,
    pageUrl: extracted.pageUrl,
    provider: options.provider,
    name: file.name,
    size: file.size,
    mime: file.mime,
  };
}
