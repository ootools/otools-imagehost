<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import type { HistoryEntry, PluginConfig, ProviderId, QueueItem, UploadResult } from './types.ts';
import { UploadError } from './types.ts';
import { loadConfig, saveConfig } from './config.ts';
import { addHistory, clearHistory, loadHistory, newEntryId, removeHistory } from './history.ts';
import { createDefaultTransport } from './transport.ts';
import { mockResolverFromLocation } from './mock/data.ts';
import { uploadOne } from './upload.ts';
import { getProvider } from './providers/index.ts';
import { useI18n } from './i18n.ts';
import ProviderPicker from './components/ProviderPicker.vue';
import DropZone from './components/DropZone.vue';
import OptionsBar from './components/OptionsBar.vue';
import UploadQueue from './components/UploadQueue.vue';
import ResultLinks from './components/ResultLinks.vue';
import HistoryPanel from './components/HistoryPanel.vue';
import SettingsPanel from './components/SettingsPanel.vue';

const { t } = useI18n();
const config = ref<PluginConfig>(loadConfig());
const history = ref<HistoryEntry[]>(loadHistory());
const provider = ref<ProviderId>(config.value.defaultProvider);
const queue = ref<QueueItem[]>([]);
const latest = ref<UploadResult | undefined>();
const showSettings = ref(false);
const toast = ref('');
const busy = ref(false);

const isMock =
  typeof import.meta.env !== 'undefined' &&
  Boolean(import.meta.env.DEV) &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('mock');
const transport = createDefaultTransport(isMock ? mockResolverFromLocation() : undefined);

const previews = new Set<string>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;

watch(config, (value) => saveConfig(value), { deep: true });

function notify(message: string) {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 2600);
}

function onFiles(files: File[]) {
  for (const file of files) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    if (previewUrl) previews.add(previewUrl);
    queue.value.push({
      id,
      file,
      name: file.name,
      size: file.size,
      status: 'pending',
      previewUrl,
    });
  }
  void processQueue();
}

async function processQueue() {
  if (busy.value) return;
  busy.value = true;
  try {
    for (let index = 0; index < queue.value.length; index += 1) {
      const item = queue.value[index]!;
      if (item.status !== 'pending') continue;
      item.status = 'uploading';
      try {
        const result = await uploadOne({
          file: item.file,
          provider: provider.value,
          config: config.value,
          transport,
          index,
          compress: config.value.settings.format === 'webp',
        });
        item.status = 'done';
        item.result = result;
        item.errorKey = undefined;
        latest.value = result;
        history.value = addHistory(
          {
            id: newEntryId(),
            url: result.url,
            pageUrl: result.pageUrl,
            name: result.name,
            provider: result.provider,
            size: result.size,
            mime: result.mime,
            createdAt: Date.now(),
          },
          config.value.settings.historyLimit,
        );
        notify(t('notify.success'));
      } catch (error) {
        item.status = 'error';
        if (error instanceof UploadError) {
          item.errorKey = error.hintKey;
          item.errorMessage = error.status ? `HTTP ${error.status}` : '';
        } else {
          item.errorKey = 'error.network';
          item.errorMessage = error instanceof Error ? error.message.slice(0, 120) : '';
        }
      }
    }
  } finally {
    busy.value = false;
  }
}

function retry(index: number) {
  const item = queue.value[index];
  if (!item) return;
  item.status = 'pending';
  item.errorKey = undefined;
  void processQueue();
}

function remove(index: number) {
  const [item] = queue.value.splice(index, 1);
  if (item?.previewUrl) {
    URL.revokeObjectURL(item.previewUrl);
    previews.delete(item.previewUrl);
  }
}

function providerLabel(id: ProviderId): string {
  return t(getProvider(id).i18nKey);
}

onMounted(() => {
  if (isMock) notify(t('hint.mock'));
});

onUnmounted(() => {
  for (const url of previews) URL.revokeObjectURL(url);
  previews.clear();
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <div class="ih-app">
    <header class="ih-header">
      <div class="ih-brand">
        <span>🖼️</span>
        <span>{{ t('appName') }}</span>
        <span class="ih-tagline">{{ t('tagline') }}</span>
      </div>
      <span class="ih-spacer" />
      <ProviderPicker v-model="provider" :config="config" />
      <button class="btn mini" @click="showSettings = true">⚙ {{ t('action.settings') }}</button>
    </header>

    <main class="ih-main">
      <section class="ih-column">
        <div class="ih-banner">{{ t('privacyNote') }}</div>
        <div class="ih-banner warn" v-if="provider === 'catbox'">{{ t('hint.catboxNotice') }}</div>
        <div class="ih-card">
          <div class="ih-card-title">{{ t('label.upload') }}</div>
          <DropZone @files="onFiles" />
          <OptionsBar v-model="config" />
          <button class="btn primary" :disabled="queue.every((item) => item.status !== 'pending')" @click="processQueue">
            {{ t('action.upload') }}
          </button>
        </div>
        <div class="ih-card">
          <div class="ih-card-title">
            {{ t('queue.title') }} <span class="count">{{ queue.length }}</span>
          </div>
          <UploadQueue :items="queue" @retry="retry" @remove="remove" />
        </div>
      </section>

      <section class="ih-column">
        <div class="ih-card">
          <div class="ih-card-title">{{ t('results.title') }}</div>
          <ResultLinks :result="latest" :format="config.settings.linkFormat" @copied="notify(t('notify.copied'))" />
        </div>
        <div class="ih-card">
          <div class="ih-card-title">
            {{ t('history.title') }} <span class="count">{{ history.length }}</span>
          </div>
          <HistoryPanel
            :entries="history"
            @remove="(id) => (history = removeHistory(id))"
            @clear="history = clearHistory()"
          />
        </div>
        <div class="ih-muted">{{ t('label.currentProvider') }}: {{ providerLabel(provider) }}</div>
      </section>
    </main>

    <SettingsPanel v-if="showSettings" v-model="config" @close="showSettings = false" />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

<style scoped>
.toast {
  position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
  background: var(--ih-accent); color: #fff; padding: 8px 16px; border-radius: 8px; z-index: 30;
  box-shadow: 0 6px 20px rgb(0 0 0 / .18); font-size: 13px;
}
</style>
