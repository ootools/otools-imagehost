<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from '../i18n.ts';

const emit = defineEmits<{ files: [File[]] }>();
const { t } = useI18n();
const active = ref(false);
const input = ref<HTMLInputElement | null>(null);
let dragDepth = 0;

function pick() {
  input.value?.click();
}

function onInput(event: Event) {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  if (files.length) emit('files', files);
  (event.target as HTMLInputElement).value = '';
}

function onDragEnter(event: DragEvent) {
  event.stopPropagation();
  dragDepth += 1;
  active.value = true;
}

function onDragOver(event: DragEvent) {
  event.stopPropagation();
  event.preventDefault();
}

function onDragLeave(event: DragEvent) {
  event.stopPropagation();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) active.value = false;
}

function onDrop(event: DragEvent) {
  event.stopPropagation();
  event.preventDefault();
  dragDepth = 0;
  active.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith('image/'));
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
    emit('files', files.filter((file) => file.type.startsWith('image/')));
  }
}

onMounted(() => window.addEventListener('paste', onPaste));
onUnmounted(() => window.removeEventListener('paste', onPaste));
</script>

<template>
  <div
    class="dropzone"
    :class="{ active }"
    role="button"
    tabindex="0"
    @click="pick"
    @keydown.enter="pick"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div class="dropzone-icon">🖼️</div>
    <div class="dropzone-title">{{ t('drop.title') }}</div>
    <div class="dropzone-hint">{{ t('drop.hint') }}</div>
    <div class="drop-chips">
      <span class="drop-chip">PNG</span>
      <span class="drop-chip">JPG</span>
      <span class="drop-chip">WEBP</span>
      <span class="drop-chip">GIF</span>
      <span class="drop-chip">⌘V</span>
    </div>
    <input ref="input" type="file" accept="image/*" multiple hidden @change="onInput" />
  </div>
</template>
