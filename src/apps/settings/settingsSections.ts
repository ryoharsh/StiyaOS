export const settingsSections = [
  { id: 'personalization', name: 'Personalization', terms: 'lock screen lockscreen wallpaper background theme dark light accent colors' },
  { id: 'desktop', name: 'Desktop', terms: 'desktop icons shortcuts size clock date name watermark' },
  { id: 'taskbar', name: 'Taskbar', terms: 'dock alignment transparency pins apps preview thumbnails assistant battery' },
  { id: 'windows', name: 'Windows', terms: 'snap window positions size remember restore animation multitasking' },
  { id: 'display', name: 'Display settings', terms: 'resolution monitor mode brightness dimming reduced motion accessibility screen' },
  { id: 'time', name: 'Date & time', terms: '12 hour 24 hour AM PM date timezone format' },
  { id: 'notifications', name: 'Notifications', terms: 'login welcome voice greeting sound alarm timer sounds banners downloads quiet mute' },
  { id: 'network', name: 'Network', terms: 'wi-fi wifi ethernet internet connection wireless airplane flight bluetooth pairing' },
  { id: 'account', name: 'Account settings', terms: 'user profile photo avatar picture password username device name sign in sign out' },
  { id: 'about', name: 'System information', terms: 'about device version browser electron language hardware storage' },
] as const;

export type SettingsSection = typeof settingsSections[number]['id'];
