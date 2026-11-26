import type { HttpResult, ProviderDescriptor, UploadContext } from '../types.ts';
import { UploadError } from '../types.ts';
import { getCredential } from '../config.ts';
import { assertHttpOk, multipartPrepareWithName, parseJson, requireUrl } from './common.ts';

const MB = 1024 * 1024;

function plainText(result: HttpResult): string {
  assertHttpOk(result);
  return (result.text ?? '').trim();
}

function withUserhash(ctx: UploadContext, id: 'catbox' | 'litterbox'): Array<{ name: string; value: string }> {
  const userhash = getCredential(ctx.config, id, 'userhash');
  return userhash ? [{ name: 'userhash', value: userhash }] : [];
}

export const freeProviders: ProviderDescriptor[] = [
  {
    id: 'catbox',
    group: 'free',
    i18nKey: 'providers.catbox',
    maxBytes: 200 * MB,
    retentionKey: 'retention.permanent',
    credentials: [
      { key: 'userhash', labelKey: 'cred.userhash', secret: true, placeholderKey: 'cred.optional' },
    ],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName(
        'https://catbox.moe/user/api.php',
        'fileToUpload',
        [{ name: 'reqtype', value: 'fileupload' }, ...withUserhash(ctx, 'catbox')],
        ctx.file,
      );
    },
    extract(result) {
      const text = plainText(result);
      if (!text || /<html|uploads? (are |is )?(temporarily )?disabled/i.test(text)) {
        throw new UploadError('http', 'hint.catboxDisabled', text.slice(0, 120), result.status);
      }
      return { url: requireUrl(text, 'hint.catboxDisabled') };
    },
  },
  {
    id: 'litterbox',
    group: 'free',
    i18nKey: 'providers.litterbox',
    maxBytes: 200 * MB,
    retentionKey: 'retention.hours',
    credentials: [
      { key: 'userhash', labelKey: 'cred.userhash', secret: true, placeholderKey: 'cred.optional' },
    ],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName(
        'https://litterbox.catbox.moe/resources/internals/api.php',
        'fileToUpload',
        [
          { name: 'reqtype', value: 'fileupload' },
          { name: 'time', value: ctx.config.settings.litterboxTime },
          ...withUserhash(ctx, 'litterbox'),
        ],
        ctx.file,
      );
    },
    extract(result) {
      return { url: requireUrl(plainText(result)) };
    },
  },
  {
    id: 'uguu',
    group: 'free',
    i18nKey: 'providers.uguu',
    maxBytes: 128 * MB,
    retentionKey: 'retention.hours3',
    credentials: [],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName('https://uguu.se/upload', 'files[]', [], ctx.file);
    },
    extract(result) {
      const json = parseJson(result);
      const files = json.files as Array<Record<string, unknown>> | undefined;
      return { url: requireUrl(files?.[0]?.url) };
    },
  },
  {
    id: 'tmpfiles',
    group: 'free',
    i18nKey: 'providers.tmpfiles',
    maxBytes: 100 * MB,
    retentionKey: 'retention.configurable',
    credentials: [],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName(
        'https://tmpfiles.org/api/v1/upload',
        'file',
        [{ name: 'expire', value: String(ctx.config.settings.tmpfilesExpire) }],
        ctx.file,
      );
    },
    extract(result) {
      const json = parseJson(result);
      const data = json.data as Record<string, unknown> | undefined;
      const raw = requireUrl(data?.url);
      // 页面 URL → 直链：https://tmpfiles.org/<id>/<name> → /dl/<id>/<name>
      return { url: raw.replace(/^https?:\/\/tmpfiles\.org\/(?!dl\/)/i, 'https://tmpfiles.org/dl/') };
    },
  },
  {
    id: 'tempsh',
    group: 'free',
    i18nKey: 'providers.tempsh',
    maxBytes: 200 * MB,
    retentionKey: 'retention.days3',
    credentials: [],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName('https://temp.sh/upload', 'file', [], ctx.file);
    },
    extract(result) {
      return { url: requireUrl(plainText(result)) };
    },
  },
  {
    id: 'x0at',
    group: 'free',
    i18nKey: 'providers.x0at',
    maxBytes: 1024 * MB,
    retentionKey: 'retention.sizeBased',
    credentials: [],
    fields: [],
    prepare(ctx) {
      return multipartPrepareWithName(
        'https://x0.at/',
        'file',
        [{ name: 'keep_name', value: '1' }],
        ctx.file,
      );
    },
    extract(result) {
      return { url: requireUrl(plainText(result)) };
    },
  },
];
