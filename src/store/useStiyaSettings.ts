import { create } from 'zustand';

const key = 'stiya.desktop-preferences.v1';

export const accents = [
  { label: 'Amber', value: '#e96948' }, { label: 'Blue', value: '#3869c5' },
  { label: 'Green', value: '#207863' }, { label: 'Purple', value: '#7052ad' },
  { label: 'Slate', value: '#515867' },
] as const;

export interface StiyaPreferences {
  theme: 'light' | 'dark' | 'system';
  accent: typeof accents[number]['value'];
  wallpaper: 'mountains' | 'studio' | 'landscape' | 'solid' | 'custom';
  wallpaperFit: 'cover' | 'contain' | 'fill';
  wallpaperColor: string;
  lockWallpaper: StiyaPreferences['wallpaper'];
  lockWallpaperFit: StiyaPreferences['wallpaperFit'];
  lockWallpaperColor: string;
  lockClock: boolean;
  lockDate: boolean;
  loginGreeting: boolean;
  brightness: number;
  desktopIcons: boolean;
  desktopIconSize: 'small' | 'standard' | 'large';
  desktopClock: boolean;
  desktopDate: boolean;
  desktopLabel: boolean;
  taskbarAlignment: 'center' | 'left';
  taskbarTranslucent: boolean;
  taskbarPreviews: boolean;
  taskbarAssistant: boolean;
  taskbarDate: boolean;
  taskbarBattery: boolean;
  pinnedApps: string[] | null;
  startPinnedApps: string[] | null;
  snapWindows: boolean;
  rememberWindows: boolean;
  reducedMotion: boolean;
  clock24Hours: boolean;
  clockBanners: boolean;
  clockSounds: boolean;
  browserNotices: boolean;
  explorerNotices: boolean;
}

export const defaultPreferences: StiyaPreferences = {
  theme: 'light', accent: '#e96948', wallpaper: 'mountains', wallpaperFit: 'cover', wallpaperColor: '#171c25',
  lockWallpaper: 'mountains', lockWallpaperFit: 'cover', lockWallpaperColor: '#171c25',
  lockClock: true, lockDate: true, loginGreeting: true,
  brightness: 100, desktopIcons: true, desktopIconSize: 'standard', desktopClock: true, desktopDate: true, desktopLabel: true,
  taskbarAlignment: 'center', taskbarTranslucent: true, taskbarPreviews: true, taskbarAssistant: true,
  taskbarDate: true, taskbarBattery: true, pinnedApps: null, startPinnedApps: null,
  snapWindows: true, rememberWindows: true, reducedMotion: false, clock24Hours: false,
  clockBanners: true, clockSounds: true, browserNotices: true, explorerNotices: true,
};

const choices = {
  theme: ['light', 'dark', 'system'],
  accent: accents.map(accent => accent.value),
  wallpaper: ['mountains', 'studio', 'landscape', 'solid', 'custom'],
  wallpaperFit: ['cover', 'contain', 'fill'],
  lockWallpaper: ['mountains', 'studio', 'landscape', 'solid', 'custom'],
  lockWallpaperFit: ['cover', 'contain', 'fill'],
  desktopIconSize: ['small', 'standard', 'large'],
  taskbarAlignment: ['center', 'left'],
} satisfies Partial<Record<keyof StiyaPreferences, readonly string[]>>;

function validValue<K extends keyof StiyaPreferences>(name: K, value: unknown): value is StiyaPreferences[K] {
  if (name === 'pinnedApps' || name === 'startPinnedApps') return value === null || Array.isArray(value) && value.every(id => typeof id === 'string');
  if (name === 'brightness') return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
  if ((name === 'wallpaperColor' || name === 'lockWallpaperColor')) return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
  if (Object.hasOwn(choices, name)) return typeof value === 'string' && (choices[name as keyof typeof choices] as readonly string[]).includes(value);
  return typeof value === 'boolean' && typeof defaultPreferences[name] === 'boolean';
}

export function normalizePreferences(value: unknown): StiyaPreferences {
  const result = { ...defaultPreferences };
  if (value && typeof value === 'object') {
    const candidate = value as Record<string, unknown>;
    function read<K extends keyof StiyaPreferences>(name: K) {
      const property = candidate[name];
      if (validValue(name, property)) result[name] = property;
    }
    (Object.keys(defaultPreferences) as (keyof StiyaPreferences)[]).forEach(read);
  }
  if (result.pinnedApps) result.pinnedApps = [...new Set(result.pinnedApps)];
  if (result.startPinnedApps) result.startPinnedApps = [...new Set(result.startPinnedApps)];
  return result;
}

function readPreferences() {
  try {
    return normalizePreferences(JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {
    return { ...defaultPreferences };
  }
}

function persist(preferences: StiyaPreferences) {
  try {
    localStorage.setItem(key, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export const useStiyaSettings = create<{
  preferences: StiyaPreferences;
  saved: boolean;
  wallpaperRevision: number;
  update: <K extends keyof StiyaPreferences>(name: K, value: StiyaPreferences[K]) => void;
  activateCustomWallpaper: (target?: 'desktop' | 'lock') => void;
  reset: () => void;
}>(set => ({
  preferences: readPreferences(),
  saved: true,
  wallpaperRevision: 0,
  update: (name, value) => {
    if (!validValue(name, value)) return;
    set(state => {
      if (state.preferences[name] === value && state.saved) return state;
      const preferences = { ...state.preferences, [name]: value };
      return { preferences, saved: persist(preferences) };
    });
  },
  activateCustomWallpaper: (target = 'desktop') => set(state => {
    const preferences = { ...state.preferences, [target === 'lock' ? 'lockWallpaper' : 'wallpaper']: 'custom' as const };
    return { preferences, saved: persist(preferences), wallpaperRevision: state.wallpaperRevision + 1 };
  }),
  reset: () => {
    const preferences = { ...defaultPreferences };
    set({ preferences, saved: persist(preferences) });
  },
}));
