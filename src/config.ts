import type { PluginConfig, ProviderId, ProviderDescriptor } from './types.ts';
import { PROVIDER_IDS } from './types.ts';

export const CONFIG_KEY = 'otools:imagehost:config:v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): StorageLike | undefined {
  if (typeof localStorage !== 'undefined') return localStorage;
  return undefined;
}

export function defaultConfig(): PluginConfig {
  const enabled: Partial<Record<ProviderId, boolean>> = {};
  for (const id of PROVIDER_IDS) enabled[id] = true;
  // 0x0.st 已停传，本项目不接入；catbox 近期可能临时关闭匿名上传，默认仍开启以便恢复后可用。
  return {
    schemaVersion: 1,
    enabled,
    defaultProvider: 'catbox',
    credentials: {},
    fields: {},
    settings: {
      maxDimension: 2048,
      quality: 0.85,
      format: 'webp',
      filenameRule: '{name}-{yyyyMMddHHmmss}',
      linkFormat: 'markdown',
      historyLimit: 200,
      litterboxTime: '24h',
      tmpfilesExpire: 21600,
      smmsBearer: false,
      githubBranch: 'main',
      githubCdn: true,
    },
  };
}

export function loadConfig(storage: StorageLike | undefined = browserStorage()): PluginConfig {
  const base = defaultConfig();
  if (!storage) return base;
  try {
    const raw = storage.getItem(CONFIG_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PluginConfig>;
    if (parsed?.schemaVersion !== 1) return base;
    return {
      schemaVersion: 1,
      enabled: { ...base.enabled, ...(parsed.enabled ?? {}) },
      defaultProvider: parsed.defaultProvider ?? base.defaultProvider,
      credentials: { ...(parsed.credentials ?? {}) },
      fields: { ...(parsed.fields ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return base;
  }
}

export function saveConfig(config: PluginConfig, storage: StorageLike | undefined = browserStorage()): void {
  storage?.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function getCredential(config: PluginConfig, provider: ProviderId, key: string): string {
  return String(config.credentials[provider]?.[key] ?? '').trim();
}

export function getField(config: PluginConfig, provider: ProviderId, key: string): string {
  return String(config.fields[provider]?.[key] ?? '').trim();
}

export function setCredential(
  config: PluginConfig,
  provider: ProviderId,
  key: string,
  value: string,
): PluginConfig {
  return {
    ...config,
    credentials: { ...config.credentials, [provider]: { ...config.credentials[provider], [key]: value } },
  };
}

export function setField(
  config: PluginConfig,
  provider: ProviderId,
  key: string,
  value: string,
): PluginConfig {
  return {
    ...config,
    fields: { ...config.fields, [provider]: { ...config.fields[provider], [key]: value } },
  };
}

/** 校验必填凭据，返回缺失项的 labelKey（由 UI 翻译）。 */
export function missingCredentials(config: PluginConfig, descriptor: ProviderDescriptor): string[] {
  return descriptor.credentials
    .filter((field) => field.required && !getCredential(config, descriptor.id, field.key))
    .map((field) => field.labelKey);
}

export function missingFields(config: PluginConfig, descriptor: ProviderDescriptor): string[] {
  return descriptor.fields
    .filter((field) => field.required && !getField(config, descriptor.id, field.key))
    .map((field) => field.labelKey);
}

/** 脱敏副本，供日志/诊断展示；真实配置不会被修改。 */
export function maskSecrets(config: PluginConfig, descriptors: ProviderDescriptor[]): PluginConfig {
  const credentials: Record<string, Record<string, string>> = {};
  for (const descriptor of descriptors) {
    const values = config.credentials[descriptor.id] ?? {};
    const masked: Record<string, string> = {};
    for (const field of descriptor.credentials) {
      const value = values[field.key] ?? '';
      masked[field.key] = value ? `${value.slice(0, 2)}***${value.slice(-2)}` : '';
    }
    credentials[descriptor.id] = masked;
  }
  return { ...config, credentials };
}

export function clearAllSecrets(config: PluginConfig): PluginConfig {
  return { ...config, credentials: {} };
}
