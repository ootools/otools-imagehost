<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { filesFromDrag, isFileDrag } from '../dnd.ts';
import { useI18n } from '../i18n.ts';

const emit = defineEmits<{ pick: []; files: [File[]] }>();
const { t } = useI18n();
const dragging = ref(false);
let dragDepth = 0;

function onDragEnter(event: DragEvent) {
  if (!isFileDrag(event)) return;
  // 自己接管投放：window 级监听在部分 WebView 里收不到 drop，必须就地 preventDefault。
  event.stopPropagation();
  dragDepth += 1;
  dragging.value = true;
}

function onDragOver(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  event.stopPropagation();
  if (!dragging.value) dragging.value = true;
}

function onDragLeave(event: DragEvent) {
  if (!isFileDrag(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dragging.value = false;
}

function onDrop(event: DragEvent) {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  event.stopPropagation();
  dragDepth = 0;
  dragging.value = false;
  const files = filesFromDrag(event);
  if (files.length) emit('files', files);
}

function onPaste(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? []);
  if (!files.length) {
    for (const item of Array.from(event.clipboardData?.items ?? [])) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  if (files.length) {
    event.preventDefault();
    emit('files', files);
  }
}

onMounted(() => window.addEventListener('paste', onPaste));
onUnmounted(() => window.removeEventListener('paste', onPaste));
</script>

<template>
  <div
    class="dropzone"
    :class="{ 'is-drag': dragging }"
    role="button"
    tabindex="0"
    @click="emit('pick')"
    @keydown.enter="emit('pick')"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div class="dropzone-icon">
      <svg viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <rect width="56" height="56" rx="16" fill="var(--ih-active)" />
        <path d="M28 36V20m0 0l-6 6m6-6l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M18 36v2.5A3.5 3.5 0 0021.5 42h13a3.5 3.5 0 003.5-3.5V36" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </div>
    <div class="dropzone-title">{{ t('ui.dropTitle') }}</div>
    <div class="dropzone-hint">{{ t('ui.dropHint') }}</div>
    <button class="btn" @click.stop="emit('pick')">{{ t('ui.chooseFile') }}</button>
    <div class="dropzone-formats">PNG · JPG · WEBP · GIF &nbsp; · &nbsp; {{ t('ui.pasteTip') }}</div>
  </div>
</template>
