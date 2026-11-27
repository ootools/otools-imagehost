<script setup lang="ts">
import { computed } from 'vue';
import type { PluginConfig, ProviderGroup, ProviderId } from '../types.ts';
import { isProviderEnabled, providersByGroup } from '../providers/index.ts';
import { useI18n } from '../i18n.ts';

const props = defineProps<{ modelValue: ProviderId; config: PluginConfig }>();
const emit = defineEmits<{ 'update:modelValue': [ProviderId] }>();
const { t } = useI18n();

const groups: ProviderGroup[] = ['free', 'token', 'custom'];
const options = computed(() =>
  groups
    .map((group) => ({
      group,
      label: t(`group.${group}`),
      items: providersByGroup(group).filter((provider) => isProviderEnabled(props.config, provider.id)),
    }))
    .filter((item) => item.items.length > 0),
);

function onChange(event: Event) {
  emit('update:modelValue', (event.target as HTMLSelectElement).value as ProviderId);
}
</script>

<template>
  <div class="provider-chip">
    <span class="chip-dot" />
    <select class="chip-select" :value="modelValue" :title="t('label.provider')" @change="onChange">
      <optgroup v-for="group in options" :key="group.group" :label="group.label">
        <option v-for="provider in group.items" :key="provider.id" :value="provider.id">
          {{ t(provider.i18nKey) }} · {{ t(provider.retentionKey) }}
        </option>
      </optgroup>
    </select>
    <svg class="chip-chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 4.5L6 7.5l3-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </div>
</template>
