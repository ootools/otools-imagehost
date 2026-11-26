import type { ProviderDescriptor } from '../types.ts';
import { UploadError } from '../types.ts';
import { parseJson } from './common.ts';
import { prepareOss, ossResultUrl } from '../signers/oss.ts';
import { prepareCos, cosResultUrl } from '../signers/cos.ts';
import { prepareQiniu, qiniuResultUrl } from '../signers/qiniu.ts';
import { prepareS3, s3ResultUrl } from '../signers/s3.ts';

const GB = 1024 * 1024 * 1024;

function putOk(result: { status: number }): void {
  if (result.status < 200 || result.status >= 300) {
    throw new UploadError('http', 'error.http', `HTTP ${result.status}`, result.status);
  }
}

export const customProviders: ProviderDescriptor[] = [
  {
    id: 'oss',
    group: 'custom',
    i18nKey: 'providers.oss',
    maxBytes: 5 * GB,
    retentionKey: 'retention.yours',
    credentials: [
      { key: 'accessKey', labelKey: 'cred.accessKey', secret: true, required: true },
      { key: 'secretKey', labelKey: 'cred.secretKey', secret: true, required: true },
    ],
    fields: [
      { key: 'bucket', labelKey: 'cred.bucket', required: true },
      { key: 'endpoint', labelKey: 'cred.endpoint', required: true, helpKey: 'cred.ossEndpointHelp' },
      { key: 'domain', labelKey: 'cred.domain', placeholderKey: 'cred.optional' },
      { key: 'pathPrefix', labelKey: 'cred.pathPrefix', placeholderKey: 'cred.optional' },
    ],
    prepare: prepareOss,
    extract(result, ctx) {
      putOk(result);
      return { url: ossResultUrl(ctx) };
    },
  },
  {
    id: 'cos',
    group: 'custom',
    i18nKey: 'providers.cos',
    maxBytes: 5 * GB,
    retentionKey: 'retention.yours',
    credentials: [
      { key: 'secretId', labelKey: 'cred.secretId', secret: true, required: true },
      { key: 'secretKey', labelKey: 'cred.secretKey', secret: true, required: true },
    ],
    fields: [
      { key: 'bucket', labelKey: 'cred.bucket', required: true },
      { key: 'region', labelKey: 'cred.region', required: true },
      { key: 'endpoint', labelKey: 'cred.endpoint', placeholderKey: 'cred.optional' },
      { key: 'domain', labelKey: 'cred.domain', placeholderKey: 'cred.optional' },
      { key: 'pathPrefix', labelKey: 'cred.pathPrefix', placeholderKey: 'cred.optional' },
    ],
    prepare: prepareCos,
    extract(result, ctx) {
      putOk(result);
      return { url: cosResultUrl(ctx) };
    },
  },
  {
    id: 'qiniu',
    group: 'custom',
    i18nKey: 'providers.qiniu',
    maxBytes: 5 * GB,
    retentionKey: 'retention.yours',
    credentials: [
      { key: 'accessKey', labelKey: 'cred.accessKey', secret: true, required: true },
      { key: 'secretKey', labelKey: 'cred.secretKey', secret: true, required: true },
    ],
    fields: [
      { key: 'bucket', labelKey: 'cred.bucket', required: true },
      { key: 'domain', labelKey: 'cred.domain', required: true, helpKey: 'cred.qiniuDomainHelp' },
      { key: 'uploadHost', labelKey: 'cred.uploadHost', placeholderKey: 'cred.qiniuUploadDefault' },
      { key: 'pathPrefix', labelKey: 'cred.pathPrefix', placeholderKey: 'cred.optional' },
    ],
    prepare: prepareQiniu,
    extract(result, ctx) {
      const json = parseJson(result);
      return { url: qiniuResultUrl(ctx, typeof json.key === 'string' ? json.key : undefined) };
    },
  },
  {
    id: 's3',
    group: 'custom',
    i18nKey: 'providers.s3',
    maxBytes: 5 * GB,
    retentionKey: 'retention.yours',
    credentials: [
      { key: 'accessKey', labelKey: 'cred.accessKey', secret: true, required: true },
      { key: 'secretKey', labelKey: 'cred.secretKey', secret: true, required: true },
      { key: 'sessionToken', labelKey: 'cred.sessionToken', secret: true, placeholderKey: 'cred.optional' },
    ],
    fields: [
      { key: 'bucket', labelKey: 'cred.bucket', required: true },
      { key: 'region', labelKey: 'cred.region', required: true, helpKey: 'cred.s3RegionHelp' },
      { key: 'endpoint', labelKey: 'cred.endpoint', required: true, helpKey: 'cred.s3EndpointHelp' },
      { key: 'pathStyle', labelKey: 'cred.pathStyle', helpKey: 'cred.pathStyleHelp' },
      { key: 'domain', labelKey: 'cred.domain', placeholderKey: 'cred.optional' },
      { key: 'pathPrefix', labelKey: 'cred.pathPrefix', placeholderKey: 'cred.optional' },
    ],
    prepare: prepareS3,
    extract(result, ctx) {
      putOk(result);
      return { url: s3ResultUrl(ctx) };
    },
  },
];
