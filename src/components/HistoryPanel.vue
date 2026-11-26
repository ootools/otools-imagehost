<script setup lang="ts">
import { computed, ref } from 'vue';
import type { HistoryEntry } from '../types.ts';
import { searchHistory } from '../history.ts';
import { formatBytes, formatTime } from '../format.ts';
import { copyText } from '../linker.ts';
import { getProvider } from '../providers/index.ts';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ entries: HistoryEntry[] }>();
const emit = defineEmits<{ remove: [string]; clear: [] }>();
const { t } = useI18n();
const query = ref('');
const visible = computed(() => searchHistory(props.entries, query.value));

async function copy(entry: HistoryEntry) {
  await copyText(entry.url);
}
</script>

<template>
  <div class="history-tools">
    <input v-model="query" class="ih-input" :placeholder="t('history.search')" />
    <button class="btn mini danger" :disabled="entries.length === 0" @click="emit('clear')">
      {{ t('action.clear') }}
    </button>
  </div>
  <div v-if="visible.length === 0" class="empty">{{ t('history.empty') }}</div>
  <div v-else class="history-list">
    <div v-for="entry in visible" :key="entry.id" class="history-row">
      <span class="h-name" :title="entry.url">{{ entry.name }}</span>
      <span class="provider-badge" :class="getProvider(entry.provider).group">{{ t(`providers.${entry.provider}`) }}</span>
      <span class="h-meta">{{ formatBytes(entry.size) }}</span>
      <span class="h-meta">{{ formatTime(entry.createdAt) }}</span>
      <button class="btn mini" @click="copy(entry)">{{ t('action.copy') }}</button>
      <button class="btn mini ghost danger" @click="emit('remove', entry.id)">×</button>
    </div>
  </div>
</template>

<style scoped>
.history-tools { display: flex; gap: 8px; }
.history-tools .ih-input { flex: 1; }
</style>
