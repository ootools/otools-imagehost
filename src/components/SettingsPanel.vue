<script setup lang="ts">
import { reactive, ref } from 'vue';
import type { PluginConfig, ProviderId } from '../types.ts';
import { PROVIDERS } from '../providers/index.ts';
import { clearAllSecrets, getCredential, getField, setCredential, setField } from '../config.ts';
import { useI18n } from '../i18n.ts';
import OptionsBar from './OptionsBar.vue';

const model = defineModel<PluginConfig>({ required: true });
const { t } = useI18n();
const revealed = reactive<Record<string, boolean>>({});
const confirmClear = ref(false);
const configured = PROVIDERS.filter((provider) => provider.group !== 'free' || provider.credentials.length > 0);

function keyFor(provider: ProviderId, key: string): string {
  return `${provider}.${key}`;
}
function updateCredential(provider: ProviderId, key: string, event: Event) {
  model.value = setCredential(model.value, provider, key, (event.target as HTMLInputElement).value);
}
function updateField(provider: ProviderId, key: string, event: Event) {
  model.value = setField(model.value, provider, key, (event.target as HTMLInputElement | HTMLSelectElement).value);
}
function patchSettings(patch: Partial<PluginConfig['settings']>) {
  model.value = { ...model.value, settings: { ...model.value.settings, ...patch } };
}
function clearSecrets() {
  // 不用 window.confirm：部分 webview 未实现 JS 对话框会直接返回 false。
  if (!confirmClear.value) {
    confirmClear.value = true;
    return;
  }
  model.value = clearAllSecrets(model.value);
  confirmClear.value = false;
}
</script>

<template>
  <div class="privacy-row">
    <svg viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1.8l4.5 1.7v3.7c0 2.7-1.8 4.5-4.5 5.4-2.7-.9-4.5-2.7-4.5-5.4V3.5L7 1.8z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M5 7l1.4 1.4L9 5.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span>{{ t('settings.privacy') }}</span>
  </div>

  <div v-for="provider in configured" :key="provider.id" class="settings-group">
    <h4>
      <label class="checkbox switch">
        <input
          type="checkbox"
          :checked="model.enabled[provider.id] !== false"
          @change="model.enabled = { ...model.enabled, [provider.id]: ($event.target as HTMLInputElement).checked }"
        />
        {{ t(provider.i18nKey) }}
      </label>
    </h4>
    <template v-if="model.enabled[provider.id] !== false">
      <div v-for="field in [...provider.credentials, ...provider.fields]" :key="field.key" class="field">
        <label>{{ t(field.labelKey) }}</label>
        <div v-if="field.key === 'pathStyle'" class="range-row">
          <select class="ih-select" :value="getField(model, provider.id, 'pathStyle') || 'false'" @change="updateField(provider.id, field.key, $event)">
            <option value="false">virtual-hosted</option>
            <option value="true">path-style</option>
          </select>
        </div>
        <div v-else-if="field.secret" class="secret-input">
          <input
            class="ih-input"
            :type="revealed[keyFor(provider.id, field.key)] ? 'text' : 'password'"
            :value="getCredential(model, provider.id, field.key)"
            :placeholder="field.placeholderKey ? t(field.placeholderKey) : ''"
            autocomplete="off"
            @input="updateCredential(provider.id, field.key, $event)"
          />
          <button class="toggle" @click="revealed[keyFor(provider.id, field.key)] = !revealed[keyFor(provider.id, field.key)]">
            {{ revealed[keyFor(provider.id, field.key)] ? t('action.hide') : t('action.show') }}
          </button>
        </div>
        <input
          v-else
          class="ih-input"
          :value="getField(model, provider.id, field.key)"
          :placeholder="field.placeholderKey ? t(field.placeholderKey) : ''"
          @input="updateField(provider.id, field.key, $event)"
        />
        <span v-if="field.helpKey" class="ih-muted">{{ t(field.helpKey) }}</span>
      </div>
    </template>
  </div>

  <div class="settings-group">
    <h4>{{ t('settings.advanced') }}</h4>
    <div class="field">
      <label>{{ t('cred.litterboxTime') }}</label>
      <select class="ih-select" :value="model.settings.litterboxTime" @change="patchSettings({ litterboxTime: ($event.target as HTMLSelectElement).value as PluginConfig['settings']['litterboxTime'] })">
        <option value="1h">1h</option><option value="12h">12h</option><option value="24h">24h</option><option value="72h">72h</option>
      </select>
    </div>
    <div class="field">
      <label>{{ t('cred.tmpfilesExpire') }}</label>
      <input class="ih-input" type="number" min="60" max="172800" :value="model.settings.tmpfilesExpire" @input="patchSettings({ tmpfilesExpire: Number(($event.target as HTMLInputElement).value) })" />
    </div>
    <label class="checkbox switch">
      <input type="checkbox" :checked="model.settings.smmsBearer" @change="patchSettings({ smmsBearer: ($event.target as HTMLInputElement).checked })" />
      {{ t('settings.smmsBearer') }}
    </label>
    <div class="field">
      <label>{{ t('cred.githubBranch') }}</label>
      <input class="ih-input" :value="model.settings.githubBranch" @input="patchSettings({ githubBranch: ($event.target as HTMLInputElement).value })" />
    </div>
    <div class="field">
      <label>{{ t('cred.historyLimit') }}</label>
      <input class="ih-input" type="number" min="10" max="2000" :value="model.settings.historyLimit" @input="patchSettings({ historyLimit: Number(($event.target as HTMLInputElement).value) })" />
    </div>
  </div>

  <div class="settings-group">
    <h4>{{ t('ui.uploadOptions') }}</h4>
    <OptionsBar v-model="model" />
  </div>

  <div v-if="confirmClear" class="ih-banner warn">{{ t('settings.clearSecretsConfirm') }}</div>
  <button class="btn danger" @click="clearSecrets">
    {{ confirmClear ? t('action.confirm') : t('settings.clearSecrets') }}
  </button>
</template>
