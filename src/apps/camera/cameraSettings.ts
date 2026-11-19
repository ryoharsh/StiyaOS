export const resolutions = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '4K': { width: 3840, height: 2160 },
} as const;
export const frameRates = [24, 30, 60] as const;
export const timers = [0, 3, 10] as const;

export interface CameraSettings {
  resolution: keyof typeof resolutions;
  fps: (typeof frameRates)[number];
  timer: (typeof timers)[number];
  grid: boolean;
  mirror: boolean;
  audio: boolean;
}

const storageKey = 'stiya-camera-settings';
const defaults: CameraSettings = { resolution: '1080p', fps: 30, timer: 0, grid: false, mirror: false, audio: true };

export function readSettings(): CameraSettings {
  try {
    const saved: Partial<CameraSettings> | null = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!saved) return defaults;
    return {
      resolution: saved.resolution && Object.hasOwn(resolutions, saved.resolution) ? saved.resolution : defaults.resolution,
      fps: saved.fps && frameRates.includes(saved.fps) ? saved.fps : defaults.fps,
      timer: saved.timer !== undefined && timers.includes(saved.timer) ? saved.timer : defaults.timer,
      grid: typeof saved.grid === 'boolean' ? saved.grid : defaults.grid,
      mirror: typeof saved.mirror === 'boolean' ? saved.mirror : defaults.mirror,
      audio: typeof saved.audio === 'boolean' ? saved.audio : defaults.audio,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: CameraSettings) {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Preferences still work for this session. */ }
}

export function cameraConstraints(resolution: CameraSettings['resolution'], fps: number, cameraId: string): MediaStreamConstraints {
  const { width, height } = resolutions[resolution];
  return {
    video: {
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: fps },
      ...(cameraId ? { deviceId: { exact: cameraId } } : {}),
    },
    audio: false,
  };
}

export function photoCrop(width: number, height: number, zoom: number) {
  const cropWidth = width / zoom;
  const cropHeight = height / zoom;
  return { left: (width - cropWidth) / 2, top: (height - cropHeight) / 2, width: cropWidth, height: cropHeight };
}
