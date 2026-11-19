import type { WindowPosition, WindowSize } from '../../types';

export type SnapTarget = 'left' | 'right' | 'maximize';
export type WindowGeometry = { position: WindowPosition; size: WindowSize };

const storageKey = 'stiya.window-layout.v1';

export function viewportSize(): WindowSize {
  return { width: window.innerWidth, height: Math.max(1, window.innerHeight - 64) };
}

export function fitGeometry(geometry: WindowGeometry, area: WindowSize, minWidth = 1, minHeight = 1): WindowGeometry {
  const width = Math.min(area.width, Math.max(minWidth, geometry.size.width));
  const height = Math.min(area.height, Math.max(minHeight, geometry.size.height));
  return {
    position: {
      x: Math.max(0, Math.min(area.width - width, geometry.position.x)),
      y: Math.max(0, Math.min(area.height - height, geometry.position.y)),
    },
    size: { width, height },
  };
}

export function snapAt(x: number, y: number, area: WindowSize, minimumWidth: number, minimumHeight: number): SnapTarget | undefined {
  if (y <= 16) return 'maximize';
  if (area.width / 2 < minimumWidth || area.height < minimumHeight || y >= area.height) return;
  if (x <= 18) return 'left';
  if (x >= area.width - 18) return 'right';
}

export function readWindowGeometry(): Record<string, WindowGeometry> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved).filter(([, geometry]) =>
      [geometry?.position?.x, geometry?.position?.y, geometry?.size?.width, geometry?.size?.height].every(Number.isFinite) &&
      geometry.size.width > 0 && geometry.size.height > 0));
  } catch {
    return {};
  }
}

export function writeWindowGeometry(layout: Record<string, WindowGeometry>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(layout));
  } catch {
    // Windows still use the in-memory layout for this session.
  }
}
