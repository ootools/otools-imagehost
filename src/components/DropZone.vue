<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from '../i18n.ts';

const emit = defineEmits<{ files: [File[]] }>();
const { t } = useI18n();
const active = ref(false);
const input = ref<HTMLInputElement | null>(null);

function pick() {
  input.value?.click();
}

function onInput(event: Event) {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  if (files.length) emit('files', files);
  (event.target as HTMLInputElement).value = '';
}

function onDrop(event: DragEvent) {
  active.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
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
    :class="{ active }"
    role="button"
    tabindex="0"
    @click="pick"
    @keydown.enter="pick"
    @dragover.prevent="active = true"
    @dragleave.prevent="active = false"
    @drop.prevent="onDrop"
  >
    <div class="dropzone-icon">🖼️</div>
    <div class="dropzone-title">{{ t('drop.title') }}</div>
    <div class="dropzone-hint">{{ t('drop.hint') }}</div>
    <input ref="input" type="file" accept="image/*" multiple hidden @change="onInput" />
  </div>
</template>
