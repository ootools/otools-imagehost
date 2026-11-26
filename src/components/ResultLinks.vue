<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { LinkFormat, UploadResult } from '../types.ts';
import { buildLinks, copyText } from '../linker.ts';
import { getProvider } from '../providers/index.ts';
import { openExternal } from 'otools-plugin-sdk/runtime';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ result?: UploadResult; format: LinkFormat }>();
const emit = defineEmits<{ copied: [] }>();
const { t } = useI18n();
const tab = ref<LinkFormat>(props.format);
const formats: LinkFormat[] = ['url', 'markdown', 'html', 'bbcode'];

const bundle = computed(() =>
  props.result ? buildLinks(props.result.url, props.result.name) : null,
);
const current = computed(() => bundle.value?.[tab.value] ?? '');

watch(() => props.format, (format) => (tab.value = format));

async function copy() {
  if (!current.value) return;
  await copyText(current.value);
  emit('copied');
}

function open() {
  if (props.result?.url) openExternal(props.result.url);
}
</script>

<template>
  <div v-if="!result" class="empty">{{ t('results.empty') }}</div>
  <div v-else class="result-card">
    <div class="result-name">
      <span class="provider-badge" :class="getProvider(result.provider).group">{{ t(`providers.${result.provider}`) }}</span>
      <span class="ih-muted">{{ result.name }}</span>
    </div>
    <div class="tabs">
      <button
        v-for="format in formats"
        :key="format"
        class="tab"
        :class="{ active: tab === format }"
        @click="tab = format"
      >
        {{ t(`format.${format}`) }}
      </button>
    </div>
    <div class="link-row">
      <div class="link-text">{{ current }}</div>
      <button class="btn mini" @click="copy">{{ t('action.copy') }}</button>
    </div>
    <div class="link-row">
      <button class="btn mini ghost" @click="open">{{ t('action.open') }}</button>
      <a v-if="result.pageUrl" :href="result.pageUrl" target="_blank" rel="noopener" class="ih-muted">
        {{ t('action.page') }}
      </a>
    </div>
  </div>
</template>
