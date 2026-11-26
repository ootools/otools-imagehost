import type { PluginConfig, ProviderDescriptor, ProviderGroup, ProviderId } from '../types.ts';
import { UploadError } from '../types.ts';
import { missingCredentials, missingFields } from '../config.ts';
import { freeProviders } from './free.ts';
import { tokenProviders } from './token.ts';
import { customProviders } from './custom.ts';

export const PROVIDERS: ProviderDescriptor[] = [...freeProviders, ...tokenProviders, ...customProviders];

export function getProvider(id: ProviderId): ProviderDescriptor {
  const provider = PROVIDERS.find((item) => item.id === id);
  if (!provider) throw new UploadError('config', 'hint.unknownProvider', `Unknown provider ${id}`);
  return provider;
}

export function providersByGroup(group: ProviderGroup): ProviderDescriptor[] {
  return PROVIDERS.filter((provider) => provider.group === group);
}

export function isProviderEnabled(config: PluginConfig, id: ProviderId): boolean {
  return config.enabled[id] !== false;
}

/** 上传前校验：开关、必填项、文件大小。返回第一个问题，否则 null。 */
export function checkProvider(
  config: PluginConfig,
  id: ProviderId,
  bytes: number,
): UploadError | null {
  const provider = getProvider(id);
  if (!isProviderEnabled(config, id)) return new UploadError('disabled', 'hint.providerDisabled', `Provider ${id} disabled`);
  const missingCredential = missingCredentials(config, provider)[0];
  if (missingCredential) return new UploadError('config', 'hint.noCredentials', `Missing ${missingCredential}`);
  const missingField = missingFields(config, provider)[0];
  if (missingField) return new UploadError('config', 'hint.noCredentials', `Missing ${missingField}`);
  if (bytes > provider.maxBytes) return new UploadError('too_large', 'error.too_large', `File too large for ${id}`);
  return null;
}

export { freeProviders, tokenProviders, customProviders };
