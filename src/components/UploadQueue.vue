<script setup lang="ts">
import type { QueueItem } from '../types.ts';
import { formatBytes } from '../format.ts';
import { useI18n } from '../i18n.ts';

defineProps<{ items: QueueItem[] }>();
const emit = defineEmits<{ retry: [number]; remove: [number] }>();
const { t } = useI18n();

function statusLabel(item: QueueItem): string {
  if (item.status === 'uploading') return t('status.uploading');
  if (item.status === 'done') return t('status.done');
  if (item.status === 'error') return t('status.error');
  return t('status.pending');
}
</script>

<template>
  <div v-if="items.length === 0" class="empty">{{ t('queue.empty') }}</div>
  <div v-else class="queue">
    <div v-for="(item, index) in items" :key="item.id" class="queue-item">
      <img v-if="item.previewUrl" class="thumb" :src="item.previewUrl" alt="" />
      <div v-else class="thumb" />
      <div class="info">
        <div class="name">{{ item.name }}</div>
        <div class="sub">
          {{ formatBytes(item.size) }}
          <span class="status-pill" :class="item.status"><span class="status-dot" :class="item.status" />{{ statusLabel(item) }}</span>
        </div>
        <div v-if="item.status === 'uploading'" class="queue-progress" />
        <div v-if="item.errorKey" class="queue-error">{{ t(item.errorKey) }} {{ item.errorMessage ?? '' }}</div>
      </div>
      <button v-if="item.status === 'error'" class="btn mini" @click="emit('retry', index)">{{ t('action.retry') }}</button>
      <button class="btn mini ghost" @click="emit('remove', index)">×</button>
    </div>
  </div>
</template>
