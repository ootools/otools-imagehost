import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addHistory,
  clearHistory,
  HISTORY_KEY,
  loadHistory,
  removeHistory,
  searchHistory,
} from './history.ts';
import type { HistoryEntry } from './types.ts';
import type { StorageLike } from './config.ts';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

function entry(id: string, name: string, provider: HistoryEntry['provider'] = 'catbox'): HistoryEntry {
  return { id, url: `https://img.test/${id}.png`, name, provider, size: 100, mime: 'image/png', createdAt: 1 };
}

test('history is newest-first and capped', () => {
  const storage = new MemoryStorage();
  addHistory(entry('1', 'a.png'), 2, storage);
  addHistory(entry('2', 'b.png'), 2, storage);
  addHistory(entry('3', 'c.png'), 2, storage);
  assert.deepEqual(loadHistory(storage).map((item) => item.id), ['3', '2']);
});

test('search covers name, url and provider case-insensitively', () => {
  const entries = [entry('1', 'Snapshot.PNG', 'imgur'), entry('2', 'cat.png')];
  assert.deepEqual(searchHistory(entries, 'SNAP').map((item) => item.id), ['1']);
  assert.deepEqual(searchHistory(entries, 'imgur').map((item) => item.id), ['1']);
  assert.deepEqual(searchHistory(entries, 'https://img.test/2').map((item) => item.id), ['2']);
});

test('remove and clear', () => {
  const storage = new MemoryStorage();
  addHistory(entry('1', 'a.png'), 10, storage);
  addHistory(entry('2', 'b.png'), 10, storage);
  assert.deepEqual(removeHistory('1', storage).map((item) => item.id), ['2']);
  assert.deepEqual(clearHistory(storage), []);
  assert.equal(storage.getItem(HISTORY_KEY), '[]');
});
