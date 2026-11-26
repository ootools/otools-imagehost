import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllSecrets,
  defaultConfig,
  getCredential,
  loadConfig,
  maskSecrets,
  saveConfig,
  setCredential,
  type StorageLike,
} from './config.ts';
import { getProvider } from './providers/index.ts';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

test('config roundtrip through storage', () => {
  const storage = new MemoryStorage();
  const config = defaultConfig();
  config.settings.maxDimension = 1024;
  saveConfig(config, storage);
  assert.equal(loadConfig(storage).settings.maxDimension, 1024);
});

test('corrupt config falls back to defaults', () => {
  const storage = new MemoryStorage();
  storage.setItem('otools:imagehost:config:v1', '{not json');
  assert.equal(loadConfig(storage).defaultProvider, 'catbox');
});

test('credentials can be set, masked and cleared', () => {
  let config = setCredential(defaultConfig(), 'imgur', 'clientId', 'super-secret-id');
  assert.equal(getCredential(config, 'imgur', 'clientId'), 'super-secret-id');
  const masked = maskSecrets(config, [getProvider('imgur')]);
  assert.equal(masked.credentials.imgur?.clientId, 'su***id');
  assert.equal(getCredential(config, 'imgur', 'clientId'), 'super-secret-id');
  config = clearAllSecrets(config);
  assert.equal(getCredential(config, 'imgur', 'clientId'), '');
});
