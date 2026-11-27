<script setup lang="ts">
import type { PluginConfig, LinkFormat } from '../types.ts';
import { useI18n } from '../i18n.ts';

const model = defineModel<PluginConfig>({ required: true });
const { t } = useI18n();
const formats: LinkFormat[] = ['url', 'markdown', 'html', 'bbcode'];

function patchSettings(patch: Partial<PluginConfig['settings']>) {
  model.value = { ...model.value, settings: { ...model.value.settings, ...patch } };
}
</script>

<template>
  <details class="options-fold">
    <summary>
      <span>{{ t('options.advanced') }}</span>
      <span class="ih-muted options-fold-hint">{{ t('options.advancedHint') }}</span>
    </summary>
    <div class="options-grid">
      <label class="checkbox switch">
        <input
          type="checkbox"
          :checked="model.settings.format === 'webp'"
          @change="patchSettings({ format: ($event.target as HTMLInputElement).checked ? 'webp' : 'keep' })"
        />
        {{ t('options.compress') }}
      </label>
      <label class="checkbox switch">
        <input
          type="checkbox"
          :checked="model.settings.githubCdn"
          @change="patchSettings({ githubCdn: ($event.target as HTMLInputElement).checked })"
        />
        {{ t('options.githubCdn') }}
      </label>
      <div class="field">
        <label>{{ t('options.maxDimension') }}</label>
        <div class="range-row">
          <input
            type="range"
            min="512"
            max="4096"
            step="256"
            :value="model.settings.maxDimension"
            @input="patchSettings({ maxDimension: Number(($event.target as HTMLInputElement).value) })"
          />
          <span class="range-pill">{{ model.settings.maxDimension }}px</span>
        </div>
      </div>
      <div class="field">
        <label>{{ t('options.quality') }}</label>
        <div class="range-row">
          <input
            type="range"
            min="0.4"
            max="1"
            step="0.05"
            :value="model.settings.quality"
            @input="patchSettings({ quality: Number(($event.target as HTMLInputElement).value) })"
          />
          <span class="range-pill">{{ Math.round(model.settings.quality * 100) }}%</span>
        </div>
      </div>
      <div class="field">
        <label>{{ t('options.filenameRule') }}</label>
        <input
          class="ih-input"
          :value="model.settings.filenameRule"
          placeholder="{name}-{yyyyMMddHHmmss}"
          @input="patchSettings({ filenameRule: ($event.target as HTMLInputElement).value })"
        />
      </div>
      <div class="field">
        <label>{{ t('options.linkFormat') }}</label>
        <select
          class="ih-select"
          :value="model.settings.linkFormat"
          @change="patchSettings({ linkFormat: ($event.target as HTMLSelectElement).value as LinkFormat })"
        >
          <option v-for="format in formats" :key="format" :value="format">{{ t(`format.${format}`) }}</option>
        </select>
      </div>
      <div class="field" style="grid-column: 1 / -1">
        <label class="ih-muted">{{ t('options.filenameHelp') }}</label>
      </div>
    </div>
  </details>
</template>
