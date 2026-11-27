<script setup lang="ts">
import type { QueueItem } from '../types.ts';
import { formatBytes } from '../format.ts';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ items: QueueItem[]; selected: number }>();
const emit = defineEmits<{ select: [number]; retry: [number]; remove: [number]; add: [] }>();
const { t } = useI18n();

function statusLabel(item: QueueItem): string {
  if (item.status === 'uploading') return t('status.uploading');
  if (item.status === 'done') return `${t('status.done')} · ${formatBytes(item.size)}`;
  if (item.status === 'error') {
    const hint = item.errorKey ? t(item.errorKey) : t('status.error');
    return item.errorMessage ? `${hint} · ${item.errorMessage}` : hint;
  }
  return t('status.pending');
}
function itemTitle(item: QueueItem): string {
  const base = `${item.name} · ${formatBytes(item.size)}`;
  return item.status === 'error' && item.errorMessage ? `${base}\n${item.errorMessage}` : base;
}
function statusClass(item: QueueItem): string {
  if (item.status === 'done' && props.selected < 0) return 'selected';
  return item.status;
}
</script>

<template>
  <div v-if="items.length === 0" class="film-strip">
    <div class="film-placeholder">{{ t('queue.empty') }}</div>
    <button class="film-add" @click="emit('add')">{{ t('ui.addImage') }}</button>
    <span class="ih-spacer" />
    <span class="film-hint">{{ t('ui.filmHint') }}</span>
  </div>
  <div v-else class="film-strip">
    <button
      v-for="(item, index) in items"
      :key="item.id"
      class="film-item"
      :class="{ selected: selected === index }"
      :title="itemTitle(item)"
      @click="emit('select', index)"
    >
      <img v-if="item.previewUrl" class="thumb" :src="item.previewUrl" alt="" />
      <svg v-else class="thumb" viewBox="0 0 128 40" fill="none" aria-hidden="true">
        <rect width="128" height="40" rx="5" fill="var(--ih-surface-2)" />
        <path d="M52 13l5-5 5 5m-5-5v14" stroke="var(--ih-text-3)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span v-if="item.status === 'uploading'" class="bar"><i /></span>
      <button
        v-if="item.status === 'error'"
        class="retry"
        :title="t('action.retry')"
        @click.stop="emit('retry', index)"
      >{{ t('action.retry') }}</button>
      <button
        v-else
        class="remove"
        :title="t('action.clear')"
        @click.stop="emit('remove', index)"
      >×</button>
      <span class="status" :class="statusClass(item)">{{ statusLabel(item) }}</span>
    </button>
    <button class="film-add" @click="emit('add')">{{ t('ui.addImage') }}</button>
    <span class="ih-spacer" />
    <span class="film-hint">{{ t('ui.filmHint') }}</span>
  </div>
</template>
