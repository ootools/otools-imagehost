export type ProviderId =
  | 'catbox'
  | 'litterbox'
  | 'uguu'
  | 'tmpfiles'
  | 'tempsh'
  | 'x0at'
  | 'imgur'
  | 'smms'
  | 'github'
  | 'oss'
  | 'cos'
  | 'qiniu'
  | 's3';

export type ProviderGroup = 'free' | 'token' | 'custom';
export type LinkFormat = 'url' | 'markdown' | 'html' | 'bbcode';

export interface Header {
  key: string;
  value: string;
  enabled?: boolean;
}

export interface PreparedFile {
  name: string;
  mime: string;
  bytes: Uint8Array;
  size: number;
  /** 原始文件字节；压缩后仍保留，供需要原图的 provider 使用。 */
  originalBytes: Uint8Array;
}

export type PreparedRequest = {
  method: 'POST' | 'PUT';
  url: string;
  headers: Header[];
  bodyType: 'binary' | 'json' | 'none';
  body: Uint8Array | string;
  timeoutSecs?: number;
};

export interface HttpResult {
  status: number;
  text: string | null;
  bodyBase64: string;
  headers: Record<string, string>;
  contentType: string;
  finalUrl?: string;
}

export interface UploadContext {
  file: PreparedFile;
  config: PluginConfig;
  /** 注入时钟，便于签名单测。 */
  now: Date;
  /** 随机 id（object key / 文件名 hash 用），注入便于单测。 */
  randomId: string;
}

export interface CredentialField {
  key: string;
  labelKey: string;
  secret?: boolean;
  required?: boolean;
  placeholderKey?: string;
  helpKey?: string;
}

export interface ProviderDescriptor {
  id: ProviderId;
  group: ProviderGroup;
  i18nKey: string;
  maxBytes: number;
  retentionKey: string;
  credentials: CredentialField[];
  fields: CredentialField[];
  prepare(ctx: UploadContext): PreparedRequest | Promise<PreparedRequest>;
  extract(result: HttpResult, ctx: UploadContext): { url: string; pageUrl?: string };
}

export interface PluginSettings {
  maxDimension: number;
  quality: number;
  format: 'webp' | 'keep';
  filenameRule: string;
  linkFormat: LinkFormat;
  historyLimit: number;
  litterboxTime: '1h' | '12h' | '24h' | '72h';
  tmpfilesExpire: number;
  smmsBearer: boolean;
  githubBranch: string;
  githubCdn: boolean;
}

export interface PluginConfig {
  schemaVersion: 1;
  enabled: Partial<Record<ProviderId, boolean>>;
  defaultProvider: ProviderId;
  credentials: Record<string, Record<string, string>>;
  fields: Record<string, Record<string, string>>;
  settings: PluginSettings;
}

export interface HistoryEntry {
  id: string;
  url: string;
  pageUrl?: string;
  name: string;
  provider: ProviderId;
  size: number;
  mime: string;
  createdAt: number;
}

export interface UploadResult {
  url: string;
  pageUrl?: string;
  provider: ProviderId;
  name: string;
  size: number;
  mime: string;
}

export interface QueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  errorKey?: string;
  errorMessage?: string;
  result?: UploadResult;
  previewUrl?: string;
}

export type UploadErrorCode =
  | 'network'
  | 'http'
  | 'parse'
  | 'config'
  | 'disabled'
  | 'too_large'
  | 'unsupported'
  | 'host_http_unavailable';

export class UploadError extends Error {
  code: UploadErrorCode;
  hintKey: string;
  status?: number;

  constructor(code: UploadErrorCode, hintKey: string, message?: string, status?: number) {
    super(message ?? hintKey);
    this.name = 'UploadError';
    this.code = code;
    this.hintKey = hintKey;
    this.status = status;
  }
}

export const PROVIDER_IDS: ProviderId[] = [
  'catbox',
  'litterbox',
  'uguu',
  'tmpfiles',
  'tempsh',
  'x0at',
  'imgur',
  'smms',
  'github',
  'oss',
  'cos',
  'qiniu',
  's3',
];
