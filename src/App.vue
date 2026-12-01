<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { HistoryEntry, PluginConfig, ProviderId, QueueItem, UploadResult } from './types.ts';
import { UploadError } from './types.ts';
import { defaultConfig } from './config.ts';
import { createImagehostStore, hostDataApi } from './dataStore.ts';
import { createPreviewDataApi } from './mock/store.ts';
import { newEntryId } from './history.ts';
import { createDefaultTransport } from './transport.ts';
import { mockResolverFromLocation } from './mock/data.ts';
import { uploadOne } from './upload.ts';
import { getProvider } from './providers/index.ts';
import { buildLinks } from './linker.ts';
import { formatBytes, formatTime } from './format.ts';
import { filesFromDrag, isFileDrag, isImageFile } from './dnd.ts';
import { useI18n } from './i18n.ts';
import ProviderPicker from './components/ProviderPicker.vue';
import DropZone from './components/DropZone.vue';
import UploadQueue from './components/UploadQueue.vue';
import ResultLinks from './components/ResultLinks.vue';
import HistoryPanel from './components/HistoryPanel.vue';
import SettingsPanel from './components/SettingsPanel.vue';

const { t } = useI18n();
const config = ref<PluginConfig>(defaultConfig());
const history = ref<HistoryEntry[]>([]);
const storageReady = ref(false);
const storageLoading = ref(false);
const storageError = ref('');
const needsLocalSetup = ref(false);
const provider = ref<ProviderId>(config.value.defaultProvider);
const queue = ref<QueueItem[]>([]);
const latest = ref<UploadResult | undefined>();
const pinned = ref<UploadResult | undefined>();
const selectedIndex = ref(-1);
const drawer = ref<'' | 'history' | 'settings'>('');
const toast = ref('');
const busy = ref(false);
const dragDepth = ref(0);
const dragCount = ref(0);
const fileInput = ref<HTMLInputElement | null>(null);

const isMock =
  typeof import.meta.env !== 'undefined' &&
  Boolean(import.meta.env.DEV) &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('mock');
const transport = createDefaultTransport(isMock ? mockResolverFromLocation() : undefined);

const previews = new Set<string>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;

let store: ReturnType<typeof createImagehostStore> | undefined;
function persistence() {
  if (!store) store = createImagehostStore(isMock ? createPreviewDataApi() : hostDataApi(), isMock ? undefined : window.localStorage);
  return store;
}
function reportStorageError(error: unknown) {
  const code = (error as {code?: string})?.code;
  storageError.value = t(code === 'conflict' ? 'storage.conflict' : code === 'unsupported' ? 'storage.unsupported' : 'storage.failed');
}
async function reloadStorage() {
  if (storageLoading.value) return;
  storageLoading.value = true;storageReady.value = false;
  try {
    const loaded = await persistence().initialize();
    config.value = loaded.config;history.value = loaded.history;provider.value = loaded.config.defaultProvider;
    needsLocalSetup.value = loaded.needsLocalSetup;storageError.value = '';storageReady.value = true;
  } catch (error) { reportStorageError(error); }
  finally { storageLoading.value = false; }
}
watch(config, (value) => {
  if (!storageReady.value || storageError.value) return;
  void persistence().saveConfig(value).then(saved => { needsLocalSetup.value = saved.needsLocalSetup; }).catch(reportStorageError);
}, {deep: true, flush: 'sync'});
async function confirmLocalSetup() {
  try { const saved = await persistence().saveConfig(config.value, true);needsLocalSetup.value = saved.needsLocalSetup;storageError.value = ''; }
  catch (error) { reportStorageError(error); }
}
async function refreshHistory() {
  if (!storageReady.value) return;
  try { history.value = await persistence().listHistory(config.value.settings.historyLimit); }
  catch (error) { reportStorageError(error); }
}
watch(drawer, (value) => { if (value === 'history') void refreshHistory(); });
async function editHistory(id?: string) {
  if (!storageReady.value) return;
  try { if (id === undefined) await persistence().clearHistory();else await persistence().removeHistory(id); }
  catch (error) { reportStorageError(error); }
  finally { try { history.value = await persistence().listHistory(config.value.settings.historyLimit); } catch (error) { reportStorageError(error); } }
}

function notify(message: string) {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ''), 2600);
}

function onFiles(files: File[]) {
  if (!storageReady.value || storageError.value) { notify(storageError.value || t('storage.loading'));return; }
  if (!files.length) return;
  const accepted = files.filter(isImageFile);
  if (!accepted.length) {
    notify(t('error.not_image'));
    return;
  }
  if (accepted.length < files.length) notify(t('error.not_image'));
  const start = queue.value.length;
  for (const file of accepted) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    if (previewUrl) previews.add(previewUrl);
    queue.value.push({ id, file, name: file.name, size: file.size, status: 'pending', previewUrl });
  }
  if (selectedIndex.value < 0) selectedIndex.value = start;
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
        const savedConfig = await persistence().runtimeConfig();
        const result = await uploadOne({
          file: item.file,
          provider: provider.value,
          config: savedConfig,
          transport,
          index,
          compress: savedConfig.settings.format === 'webp',
        });
        item.status = 'done';
        item.result = result;
        item.errorKey = undefined;
        latest.value = result;
        pinned.value = undefined;
        if (selectedIndex.value < 0) selectedIndex.value = index;
        try {
          history.value = (await persistence().addHistory(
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
        )).slice(0, savedConfig.settings.historyLimit);
          notify(t('notify.success'));
        } catch (error) {
          // Upload succeeded: keep its result and never retry the upload just because persistence failed.
          reportStorageError(error);
        }
      } catch (error) {
        item.status = 'error';
        if (error instanceof UploadError) {
          item.errorKey = error.hintKey;
          item.errorMessage = error.message && error.message !== error.hintKey
            ? error.message.slice(0, 200)
            : error.status ? `HTTP ${error.status}` : '';
        } else {
          if ((error as {code?: string})?.code) reportStorageError(error);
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
  if (selectedIndex.value === index) selectedIndex.value = queue.value.length ? 0 : -1;
  else if (selectedIndex.value > index) selectedIndex.value -= 1;
}

function select(index: number) {
  pinned.value = undefined;
  selectedIndex.value = index;
}

function clearQueue() {
  for (const item of queue.value) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      previews.delete(item.previewUrl);
    }
  }
  queue.value = [];
  selectedIndex.value = -1;
  pinned.value = undefined;
  latest.value = undefined;
}

function openHistory(entry: HistoryEntry) {
  pinned.value = {
    url: entry.url,
    pageUrl: entry.pageUrl,
    provider: entry.provider,
    name: entry.name,
    size: entry.size,
    mime: entry.mime,
  };
  selectedIndex.value = -1;
  drawer.value = '';
}

const activeItem = computed<QueueItem | undefined>(() =>
  selectedIndex.value >= 0 ? queue.value[selectedIndex.value] : undefined,
);
const activeResult = computed<UploadResult | undefined>(
  () => pinned.value ?? activeItem.value?.result ?? latest.value,
);
const doneResults = computed<UploadResult[]>(() =>
  queue.value.filter((item) => item.status === 'done' && item.result).map((item) => item.result!),
);
const previewUrl = computed(() => activeItem.value?.previewUrl);
const activeProvider = computed(() => getProvider(activeResult.value?.provider ?? provider.value));
const compressedFrom = computed<string | null>(() => {
  if (!activeItem.value || config.value.settings.format !== 'webp') return null;
  const type = activeItem.value.file.type;
  const from = (type || '').split('/')[1]?.toUpperCase();
  return from && from !== 'WEBP' ? from : null;
});

/* 整窗拖拽兜底；DropZone 会就地接管并阻止冒泡，避免重复添加。 */
function onDragEnter(event: DragEvent) {
  if (!isFileDrag(event)) return;
  dragDepth.value += 1;
  dragCount.value = Math.max(dragCount.value, event.dataTransfer?.items.length ?? 0);
}
function onDragOver(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
}
function onDragLeave(event: DragEvent) {
  if (!isFileDrag(event)) return;
  dragDepth.value = Math.max(0, dragDepth.value - 1);
}
function onWindowDrop(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  dragDepth.value = 0;
  dragCount.value = 0;
  const files = filesFromDrag(event);
  if (files.length) onFiles(files);
}
function onPickInput(event: Event) {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  (event.target as HTMLInputElement).value = '';
  if (files.length) onFiles(files);
}
function pickFiles() {
  fileInput.value?.click();
}

onMounted(() => {
  void reloadStorage();
  window.addEventListener('dragenter', onDragEnter);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('dragleave', onDragLeave);
  window.addEventListener('drop', onWindowDrop);
  if (isMock) notify(t('hint.mock'));
});
onUnmounted(() => {
  window.removeEventListener('dragenter', onDragEnter);
  window.removeEventListener('dragover', onDragOver);
  window.removeEventListener('dragleave', onDragLeave);
  window.removeEventListener('drop', onWindowDrop);
  for (const url of previews) URL.revokeObjectURL(url);
  previews.clear();
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <div class="ih-app" :aria-busy="storageLoading">
    <div v-if="storageError || !storageReady" class="ih-storage-notice" role="status">
      <span>{{ storageError || t('storage.loading') }}</span>
      <button v-if="storageError" class="btn mini" :disabled="storageLoading" @click="reloadStorage">{{ t('storage.reload') }}</button>
    </div>
    <!-- 顶栏 -->
    <header class="ih-header">
      <div class="ih-brand">
        <svg class="ih-logo" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="4" width="24" height="20" rx="3" stroke="currentColor" stroke-width="1.5" />
          <circle cx="9" cy="10.5" r="2" fill="currentColor" />
          <path d="M3 21l6.5-6 4.5 4 4-3 7 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="brand-title">{{ t('appName') }}</span>
        <span class="brand-sub">ImageHost</span>
      </div>
      <span class="ih-spacer" />
      <ProviderPicker v-model="provider" :config="config" />
      <nav class="ih-header-links">
        <button class="ih-link" @click="drawer = 'history'">{{ t('ui.tabHistory') }}</button>
        <span class="ih-link-dot">·</span>
        <button class="ih-link" @click="drawer = 'settings'">{{ t('ui.tabSettings') }}</button>
      </nav>
    </header>

    <div class="ih-divider" />

    <!-- 主舞台区 -->
    <main class="ih-stage">
      <section class="ih-stage-left">
        <div class="ih-canvas" :class="{ 'is-active': dragDepth > 0 }">
          <template v-if="activeResult">
            <img v-if="previewUrl" class="ih-canvas-photo" :src="previewUrl" alt="" />
            <svg v-else class="ih-canvas-art" viewBox="0 0 688 445" fill="none" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <rect width="688" height="445" fill="var(--ih-surface)" />
              <g stroke="var(--ih-border-soft)" stroke-width="1">
                <path d="M0 89h688M0 178h688M0 267h688M0 356h688M138 0v445M275 0v445M413 0v445M550 0v445" />
              </g>
              <rect x="144" y="72" width="400" height="300" rx="10" fill="var(--ih-bg)" stroke="var(--ih-border)" stroke-width="1.5" />
              <rect x="160" y="88" width="368" height="268" rx="6" fill="var(--ih-active)" />
              <circle cx="450" cy="150" r="30" fill="var(--ih-warn)" opacity=".55" />
              <path d="M160 310l90-80 65 55 60-42 153 67v46H160z" fill="var(--ih-accent)" opacity=".55" />
              <path d="M160 336l110-60 70 42 80-30 108 48v20H160z" fill="var(--ih-accent)" opacity=".8" />
            </svg>
            <span class="ih-count-pill">{{ selectedIndex >= 0 ? selectedIndex + 1 : 1 }} / {{ Math.max(queue.length, 1) }}</span>
          </template>
          <DropZone v-else @pick="pickFiles" @files="onFiles" />

          <div v-if="dragDepth > 0" class="drag-hint">
            <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <path d="M14 20V8m0 0l-5 5m5-5l5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M6 20v1a3 3 0 003 3h10a3 3 0 003-3v-1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
            <span class="main">{{ t('drop.overlayTitle') }}</span>
            <span class="sub">{{ dragCount ? t('ui.dragAddHint', { n: dragCount }) : t('drop.overlayHint') }}</span>
          </div>
        </div>

        <div class="ih-stage-meta is-error" v-if="activeItem?.status === 'error'">
          <span class="err-title">{{ activeItem.errorKey ? t(activeItem.errorKey) : t('status.error') }}</span>
          <span v-if="activeItem.errorMessage" class="err-detail">{{ activeItem.errorMessage }}</span>
        </div>
        <div class="ih-stage-meta" v-else-if="activeResult">
          <span>{{ activeResult?.name }} · {{ formatBytes(activeResult?.size ?? 0) }} · {{ t(activeProvider.i18nKey) }}</span>
          <span v-if="compressedFrom" class="dim">{{ t('ui.compressedFrom', { from: compressedFrom }) }}</span>
        </div>
        <div class="ih-stage-meta" v-else>
          <span>{{ t('ui.stageEmpty') }}</span>
          <span class="dim">{{ t('ui.stageEmptyHint') }}</span>
        </div>
      </section>

      <aside class="ih-result">
        <ResultLinks
          :result="activeResult"
          :format="config.settings.linkFormat"
          :all-results="doneResults"
          @copied="notify(t('notify.copied'))"
        />
      </aside>
    </main>

    <div class="ih-divider" />

    <!-- 底部横向胶片带 -->
    <section class="ih-film">
      <div class="ih-film-head">
        <span class="ih-section-title">{{ t('ui.queueTitle') }}</span>
        <span class="count">{{ queue.length }}</span>
        <span class="ih-spacer" />
        <span class="actions">
          <button v-if="history.length" @click="drawer = 'history'">{{ t('ui.tabHistory') }}</button>
          <button class="danger" :disabled="queue.length === 0" @click="clearQueue">{{ t('action.clear') }}</button>
        </span>
      </div>
      <UploadQueue
        :items="queue"
        :selected="selectedIndex"
        @select="select"
        @retry="retry"
        @remove="remove"
        @add="pickFiles"
      />
    </section>

    <div class="ih-divider" />

    <!-- 底部状态栏 -->
    <footer class="ih-status">
      <span>{{ t('ui.footerHint') }}</span>
      <span class="ih-spacer" />
      <span class="params">{{ t('ui.params', { rule: config.settings.filenameRule }) }}</span>
      <span class="dot" />
      <span class="version">v0.1.4</span>
    </footer>

    <!-- 抽屉：历史 / 设置 -->
    <div v-if="drawer" class="ih-drawer-mask" @click.self="drawer = ''">
      <div class="ih-drawer">
        <div class="ih-drawer-head">
          <span class="ih-drawer-title">{{ t(drawer === 'history' ? 'history.title' : 'settings.title') }}</span>
          <button class="ih-icon-btn" :title="t('ui.tabHistory')" @click="drawer = ''">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
        </div>
        <div class="segmented">
          <button :class="{ active: drawer === 'history' }" @click="drawer = 'history'">{{ t('ui.tabHistory') }}</button>
          <button :class="{ active: drawer === 'settings' }" @click="drawer = 'settings'">{{ t('ui.tabSettings') }}</button>
        </div>
        <div class="ih-drawer-body">
          <HistoryPanel
            v-if="drawer === 'history'"
            :entries="history"
            @open="openHistory"
            @remove="(id) => editHistory(id)"
            @clear="editHistory()"
          />
          <div v-else>
            <div v-if="needsLocalSetup" class="ih-storage-notice">
              <span>{{ t('storage.localSetup') }}</span>
              <button class="btn mini" :disabled="!storageReady || !!storageError" @click="confirmLocalSetup">{{ t('storage.confirm') }}</button>
            </div>
            <fieldset :disabled="!storageReady || !!storageError" class="ih-storage-fields"><SettingsPanel v-model="config" /></fieldset>
          </div>
        </div>
        <div class="ih-drawer-foot">
          <button
            v-if="drawer === 'history'"
            class="btn mini danger"
            :disabled="history.length === 0"
            @click="editHistory()"
          >{{ t('ui.clearHistory') }}</button>
          <button v-else class="btn mini" :disabled="storageLoading" @click="reloadStorage">{{ t('storage.reload') }}</button>
          <button class="btn primary" @click="drawer = ''">{{ t('ui.done') }}</button>
        </div>
      </div>
    </div>

    <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onPickInput" />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>
