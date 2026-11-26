import type { LinkFormat } from './types.ts';

export type LinkBundle = Record<LinkFormat, string>;

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_{}[\]()#+\-.!])/g, '\\$1');
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildLinks(url: string, name: string): LinkBundle {
  const wrappedUrl = /[\s()]/.test(url) ? `<${url}>` : url;
  return {
    url,
    markdown: `![${escapeMarkdown(name)}](${wrappedUrl})`,
    html: `<img src="${escapeAttr(url)}" alt="${escapeAttr(name)}" />`,
    bbcode: `[img]${url}[/img]`,
  };
}

/** 优先宿主剪贴板 API，回退浏览器剪贴板。 */
export async function copyText(text: string): Promise<void> {
  const otools = (globalThis as unknown as { otools?: { copyText?(value: string): void } }).otools;
  if (otools?.copyText) {
    otools.copyText(text);
    return;
  }
  await navigator.clipboard.writeText(text);
}
