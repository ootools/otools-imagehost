import type { ProviderDescriptor } from '../types.ts';
import { UploadError } from '../types.ts';
import { getCredential, getField } from '../config.ts';
import { bytesToBase64 } from '../signers/crypto.ts';
import { multipartPrepareWithName, parseJson, requireUrl } from './common.ts';

const MB = 1024 * 1024;

function need(value: string, hintKey: string): void {
  if (!value) throw new UploadError('config', hintKey, `Missing ${hintKey}`);
}

export const tokenProviders: ProviderDescriptor[] = [
  {
    id: 'imgur',
    group: 'token',
    i18nKey: 'providers.imgur',
    maxBytes: 10 * MB,
    retentionKey: 'retention.permanent',
    credentials: [
      { key: 'clientId', labelKey: 'cred.clientId', secret: true, required: true, helpKey: 'cred.clientIdHelp' },
    ],
    fields: [],
    prepare(ctx) {
      const clientId = getCredential(ctx.config, 'imgur', 'clientId');
      need(clientId, 'hint.noCredentials');
      return multipartPrepareWithName(
        'https://api.imgur.com/3/image',
        'image',
        [],
        ctx.file,
        [{ key: 'Authorization', value: `Client-ID ${clientId}` }, { key: 'Accept', value: 'application/json' }],
      );
    },
    extract(result) {
      const json = parseJson(result);
      const data = json.data as Record<string, unknown> | undefined;
      return { url: requireUrl(data?.link) };
    },
  },
  {
    id: 'smms',
    group: 'token',
    i18nKey: 'providers.smms',
    maxBytes: 10 * MB,
    retentionKey: 'retention.permanent',
    credentials: [
      { key: 'token', labelKey: 'cred.token', secret: true, required: true, helpKey: 'cred.smmsHelp' },
    ],
    fields: [],
    prepare(ctx) {
      const token = getCredential(ctx.config, 'smms', 'token');
      need(token, 'hint.noCredentials');
      const authorization = ctx.config.settings.smmsBearer ? `Bearer ${token}` : token;
      return multipartPrepareWithName(
        'https://sm.ms/api/v2/upload',
        'smfile',
        [{ name: 'format', value: 'json' }],
        ctx.file,
        [{ key: 'Authorization', value: authorization }],
      );
    },
    extract(result) {
      const json = parseJson(result);
      const data = json.data as Record<string, unknown> | undefined;
      // 重复图片时 success:false，但 data.url 仍有效，必须先取 URL。
      return { url: requireUrl(data?.url) };
    },
  },
  {
    id: 'github',
    group: 'token',
    i18nKey: 'providers.github',
    maxBytes: 100 * MB,
    retentionKey: 'retention.permanent',
    credentials: [
      { key: 'token', labelKey: 'cred.pat', secret: true, required: true, helpKey: 'cred.githubHelp' },
    ],
    fields: [
      { key: 'owner', labelKey: 'cred.owner', required: true },
      { key: 'repo', labelKey: 'cred.repo', required: true },
    ],
    prepare(ctx) {
      const token = getCredential(ctx.config, 'github', 'token');
      const owner = getField(ctx.config, 'github', 'owner');
      const repo = getField(ctx.config, 'github', 'repo');
      need(token, 'hint.noCredentials');
      need(owner, 'hint.noCredentials');
      need(repo, 'hint.noCredentials');
      const branch = ctx.config.settings.githubBranch || 'main';
      const now = ctx.now;
      const pad = (value: number) => String(value).padStart(2, '0');
      const stamp = `${now.getFullYear()}/${pad(now.getMonth() + 1)}`;
      const name = ctx.file.name.replace(/[^\w.\-]/g, '_');
      const path = `${stamp}/${name}`;
      const encodedPath = path.split('/').map((part) => encodeURIComponent(part)).join('/');
      return {
        method: 'PUT',
        url: `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`,
        headers: [
          { key: 'Authorization', value: `Bearer ${token}` },
          { key: 'Accept', value: 'application/vnd.github+json' },
          { key: 'Content-Type', value: 'application/json' },
        ],
        bodyType: 'json',
        body: JSON.stringify({
          message: `upload ${name} via OTools ImageHost`,
          content: bytesToBase64(ctx.file.bytes),
          branch,
        }),
        timeoutSecs: 90,
      };
    },
    extract(result, ctx) {
      const json = parseJson(result);
      const owner = getField(ctx.config, 'github', 'owner');
      const repo = getField(ctx.config, 'github', 'repo');
      const branch = ctx.config.settings.githubBranch || 'main';
      const content = json.content as Record<string, unknown> | undefined;
      const htmlUrl = typeof content?.html_url === 'string' ? content.html_url : undefined;
      const now = ctx.now;
      const pad = (value: number) => String(value).padStart(2, '0');
      const path = `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${ctx.file.name.replace(/[^\w.\-]/g, '_')}`;
      const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
      const cdn = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`;
      return {
        url: ctx.config.settings.githubCdn ? cdn : raw,
        pageUrl: htmlUrl,
      };
    },
  },
];
