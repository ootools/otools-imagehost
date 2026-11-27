<script setup lang="ts">
import { computed, ref } from 'vue';
import type { HistoryEntry } from '../types.ts';
import { searchHistory } from '../history.ts';
import { formatTime } from '../format.ts';
import { copyText } from '../linker.ts';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ entries: HistoryEntry[] }>();
const emit = defineEmits<{ open: [HistoryEntry]; remove: [string]; clear: [] }>();
const { t } = useI18n();
const query = ref('');
const visible = computed(() => searchHistory(props.entries, query.value));
const brokenThumbs = ref<Set<string>>(new Set());

function markBroken(entry: HistoryEntry) {
  if (brokenThumbs.value.has(entry.id)) return;
  brokenThumbs.value = new Set(brokenThumbs.value).add(entry.id);
}

async function copy(entry: HistoryEntry) {
  await copyText(entry.url);
}
</script>

<template>
  <div class="history-search">
    <svg viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="6.2" cy="6.2" r="4.2" stroke="currentColor" stroke-width="1.4" />
      <path d="M9.4 9.4L12.5 12.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    </svg>
    <input v-model="query" :placeholder="t('history.search')" />
  </div>

  <div v-if="visible.length === 0" class="empty">{{ t('history.empty') }}</div>
  <template v-else>
    <span class="history-group">{{ t('ui.historyTotal', { n: entries.length }) }}</span>
    <div class="history-list">
      <div v-for="entry in visible" :key="entry.id" class="history-row" @click="emit('open', entry)">
        <span v-if="brokenThumbs.has(entry.id)" class="thumb thumb-fallback" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.5" />
            <circle cx="8.5" cy="10" r="1.5" fill="currentColor" />
            <path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <img
          v-else
          class="thumb"
          :src="entry.url"
          alt=""
          loading="lazy"
          @error="markBroken(entry)"
        />
        <div class="info">
          <div class="name" :title="entry.url">{{ entry.name }}</div>
          <div class="time">{{ formatTime(entry.createdAt) }}</div>
        </div>
        <button class="copy" :title="t('action.copy')" @click.stop="copy(entry)">{{ t('action.copy') }}</button>
        <button class="ih-icon-btn" :title="t('action.clear')" @click.stop="emit('remove', entry.id)">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>
    <span class="ih-muted">{{ t('ui.historyHint') }}</span>
  </template>
</template>
