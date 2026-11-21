import { create } from 'zustand';
import { isStoredAppIcon } from '../utils/appIcons';

const storageKey = 'stiya.installed-apps.v1';
export const protectedApps = new Set(['appstore', 'settings', 'chrome', 'explorer']);

export interface CustomWebApp { id: string; name: string; url: string; icon?: string }
interface AppState { removedIds: string[]; customApps: CustomWebApp[] }

export function normalizeAppUrl(input: string) {
  const url = new URL(input.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) {
    throw new Error('Enter an HTTPS website address without a username or password.');
  }
  return url.href;
}

export function normalizeAppState(value: unknown): AppState {
  const state: AppState = { removedIds: [], customApps: [] };
  if (!value || typeof value !== 'object') return state;
  const data = value as Record<string, unknown>;
  if (Array.isArray(data.removedIds)) state.removedIds = [...new Set(data.removedIds.filter((id): id is string => typeof id === 'string' && !protectedApps.has(id)))];
  if (Array.isArray(data.customApps)) for (const value of data.customApps) {
    if (!value || typeof value !== 'object') continue;
    const app = value as Record<string, unknown>;
    if (typeof app.id !== 'string' || !/^custom-[a-z\d-]+$/i.test(app.id) || typeof app.name !== 'string' || !app.name.trim() || app.name.length > 60 || typeof app.url !== 'string') continue;
    try {
      const url = normalizeAppUrl(app.url);
      if (state.customApps.some(item => item.id === app.id || item.url === url)) continue;
      state.customApps.push({ id: app.id, name: app.name.trim(), url, ...(isStoredAppIcon(app.icon) ? { icon: app.icon } : {}) });
    } catch { /* Ignore invalid saved entries. */ }
  }
  return state;
}

function readState() {
  try { return normalizeAppState(JSON.parse(localStorage.getItem(storageKey) || '{}')); }
  catch { return normalizeAppState(null); }
}

function persist(state: AppState) {
  // Persist before changing the launcher so a failed write cannot look installed.
  localStorage.setItem(storageKey, JSON.stringify(state));
  return state;
}

export const useInstalledApps = create<AppState & {
  install: (id: string) => void;
  uninstall: (id: string) => void;
  addCustom: (name: string, url: string, icon?: string) => string;
  setIcon: (id: string, icon: string) => void;
}>(set => ({
  ...readState(),
  install: id => set(state => persist({ customApps: state.customApps, removedIds: state.removedIds.filter(item => item !== id) })),
  uninstall: id => {
    if (protectedApps.has(id)) throw new Error('This system app is required by StiyaOS.');
    set(state => persist({ customApps: state.customApps, removedIds: [...new Set([...state.removedIds, id])] }));
  },
  setIcon: (id, icon) => {
    if (!isStoredAppIcon(icon)) throw new Error('Choose a valid app icon.');
    set(state => persist({ removedIds: state.removedIds, customApps: state.customApps.map(app => app.id === id ? { ...app, icon } : app) }));
  },
  addCustom: (inputName, inputUrl, icon) => {
    const name = inputName.trim();
    if (!name || name.length > 60) throw new Error('Enter an app name between 1 and 60 characters.');
    if (icon !== undefined && !isStoredAppIcon(icon)) throw new Error('Choose a valid app icon.');
    let url: string;
    try { url = normalizeAppUrl(inputUrl); }
    catch { throw new Error('Enter a valid HTTPS website address.'); }
    let id = '';
    set(state => {
      const existing = state.customApps.find(app => app.url === url);
      id = existing?.id ?? `custom-${crypto.randomUUID()}`;
      return persist({ removedIds: state.removedIds.filter(item => item !== id),
        customApps: existing ? state.customApps.map(app => app.id === id && icon ? { ...app, icon } : app)
          : [...state.customApps, { id, name, url, ...(icon ? { icon } : {}) }] });
    });
    return id;
  },
}));
