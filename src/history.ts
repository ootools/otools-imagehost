import type { HistoryEntry } from './types.ts';
import type { StorageLike } from './config.ts';

export const HISTORY_KEY = 'otools:imagehost:history:v1';

function browserStorage(): StorageLike | undefined {
  if (typeof localStorage !== 'undefined') return localStorage;
  return undefined;
}

export function newEntryId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadHistory(storage: StorageLike | undefined = browserStorage()): HistoryEntry[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(HISTORY_KEY) ?? '[]') as HistoryEntry[];
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.url === 'string') : [];
  } catch {
    return [];
  }
}

export function addHistory(
  entry: HistoryEntry,
  limit: number,
  storage: StorageLike | undefined = browserStorage(),
): HistoryEntry[] {
  const next = [entry, ...loadHistory(storage)].slice(0, Math.max(1, limit));
  storage?.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function searchHistory(entries: HistoryEntry[], query: string): HistoryEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return entries;
  return entries.filter((entry) =>
    [entry.name, entry.url, entry.provider, entry.pageUrl ?? '']
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

export function removeHistory(
  id: string,
  storage: StorageLike | undefined = browserStorage(),
): HistoryEntry[] {
  const next = loadHistory(storage).filter((entry) => entry.id !== id);
  storage?.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function clearHistory(storage: StorageLike | undefined = browserStorage()): HistoryEntry[] {
  storage?.setItem(HISTORY_KEY, '[]');
  return [];
}
