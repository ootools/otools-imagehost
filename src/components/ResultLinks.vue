<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { LinkFormat, UploadResult } from '../types.ts';
import { buildLinks, copyText } from '../linker.ts';
import { getProvider } from '../providers/index.ts';
import { openExternal } from 'otools-plugin-sdk/runtime';
import { formatBytes } from '../format.ts';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ result?: UploadResult; format: LinkFormat; allResults: UploadResult[] }>();
const emit = defineEmits<{ copied: [] }>();
const { t } = useI18n();
const tab = ref<LinkFormat>(props.format);
const formats: LinkFormat[] = ['url', 'markdown', 'html', 'bbcode'];

const bundle = computed(() => (props.result ? buildLinks(props.result.url, props.result.name) : null));
const current = computed(() => bundle.value?.[tab.value] ?? '');
const allCount = computed(() => props.allResults.length);

watch(() => props.format, (format) => (tab.value = format));

async function copy() {
  if (!current.value) return;
  await copyText(current.value);
  emit('copied');
}
async function copyAll() {
  const lines = props.allResults.map((result) => buildLinks(result.url, result.name)[tab.value]);
  if (!lines.length) return;
  await copyText(lines.join('\n'));
  emit('copied');
}
function open() {
  if (props.result?.url) openExternal(props.result.url);
}
</script>

<template>
  <template v-if="!result">
    <div class="ih-section-head">
      <span class="ih-section-title">{{ t('results.title') }}</span>
      <span class="ih-section-note">{{ t('ui.resultHint') }}</span>
    </div>
    <div class="ih-result-empty">
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M13 19l6-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <path d="M11.5 22l-2 2a4.5 4.5 0 01-6.4-6.4l3.4-3.4a4.5 4.5 0 016.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <path d="M20.5 10l2-2a4.5 4.5 0 016.4 6.4l-3.4 3.4a4.5 4.5 0 01-6.4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <span class="hint">{{ t('results.empty') }}</span>
      <span class="sub">URL / Markdown / HTML / BBCode</span>
    </div>
  </template>

  <template v-else>
    <div class="ih-section-head">
      <span class="ih-section-title">{{ t('results.title') }}</span>
      <button class="ih-text-btn" @click="open">{{ t('action.open') }}</button>
    </div>
    <div class="tabs">
      <button
        v-for="format in formats"
        :key="format"
        class="tab"
        :class="{ active: tab === format }"
        @click="tab = format"
      >{{ t(`format.${format}`) }}</button>
    </div>
    <div class="link-row">
      <div class="link-field" :title="current">{{ current }}</div>
      <button class="btn primary" @click="copy">{{ t('action.copy') }}</button>
    </div>
    <div class="result-sub">
      <span class="provider-badge" :class="getProvider(result.provider).group">{{ t(`providers.${result.provider}`) }}</span>
      <span class="size">{{ formatBytes(result.size) }}</span>
    </div>
    <div class="format-preview">
      <span class="label">{{ t('ui.formatPreview') }}</span>
      <div class="code">{{ current }}</div>
      <span class="tip">{{ t('ui.formatPreviewHint') }}</span>
    </div>
    <div class="ih-result-gap" />
    <div class="ih-divider" />
    <button class="btn" :disabled="allCount === 0" @click="copyAll">{{ t('ui.copyAll', { n: allCount }) }}</button>
  </template>
</template>
