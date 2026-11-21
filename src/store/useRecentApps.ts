import { create } from 'zustand';

const storageKey = 'stiya.start-recent-apps.v1';
const limit = 8;

function readHistory(): string[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(items) ? [...new Set(items.filter((id): id is string => typeof id === 'string'))].slice(0, limit) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: string[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // The current session can still show recent apps.
  }
}

export const useRecentApps = create<{
  items: string[];
  record: (appId: string) => void;
  clear: () => void;
  remove: (appId: string) => void;
}>(set => ({
  items: readHistory(),
  record: appId => set(({ items }) => {
    const next = [appId, ...items.filter(id => id !== appId)].slice(0, limit);
    saveHistory(next);
    return { items: next };
  }),
  remove: appId => set(({ items }) => {
    const next = items.filter(id => id !== appId);
    saveHistory(next);
    return { items: next };
  }),
  clear: () => {
    saveHistory([]);
    set({ items: [] });
  },
}));
