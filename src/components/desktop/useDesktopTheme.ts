import { useSyncExternalStore } from 'react';
import { useStiyaSettings } from '../../store/useStiyaSettings';

const darkQuery = '(prefers-color-scheme: dark)';

function subscribe(callback: () => void) {
  const media = window.matchMedia(darkQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

export function useDesktopTheme() {
  const theme = useStiyaSettings(state => state.preferences.theme);
  const systemDark = useSyncExternalStore(subscribe, () => window.matchMedia(darkQuery).matches, () => false);
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
}
