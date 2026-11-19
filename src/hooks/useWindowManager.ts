import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fitGeometry, readWindowGeometry, viewportSize, writeWindowGeometry, type SnapTarget } from '../components/window/windowGeometry';
import type { AppDefinition, WindowInstance, WindowState } from '../types';
import { useStiyaSettings } from '../store/useStiyaSettings';
import { useRecentApps } from '../store/useRecentApps';
 
const CASCADE_OFFSET = 28;   // px offset per new window
 
export function useWindowManager() {
  const [windows, setWindows] = useState<WindowInstance[]>([]);
  const [desktopHidden, setDesktopHidden] = useState<Set<string>>(() => new Set());
  const [initialLayout] = useState(readWindowGeometry);
  const savedLayout = useRef(initialLayout);
  const openCountRef = useRef(0); // tracks total windows ever opened for cascade
 
  // ─── Open ───────────────────────────────────────────────────────────────
 
  const openWindow = useCallback((appDef: AppDefinition) => {
    const count = openCountRef.current++;
    const area = viewportSize();
    const { width: w, height: h } = area;
    const width = Math.min(w, appDef.defaultSize.width);
    const height = Math.min(h, appDef.defaultSize.height);
 
    const position = {
      x: Math.max(0, Math.min(w - width, (w - width) / 2 + (count % 8) * CASCADE_OFFSET)),
      y: Math.max(0, Math.min(h - height, (h - height) / 2 + (count % 8) * CASCADE_OFFSET - 8)),
    };
 
    const { reducedMotion, rememberWindows } = useStiyaSettings.getState().preferences;
    const remembered = rememberWindows && Object.hasOwn(savedLayout.current, appDef.id) ? savedLayout.current[appDef.id] : undefined;
    const geometry = fitGeometry(remembered ?? { position, size: { width, height } }, area, appDef.windowOptions?.minWidth, appDef.windowOptions?.minHeight);
    const instance: WindowInstance = {
      instanceId: `${appDef.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      appId: appDef.id,
      name: appDef.name,
      icon: appDef.icon,
      state: reducedMotion ? 'open' : 'opening',
      ...geometry,
      defaultSize: appDef.defaultSize,
      zIndex: 0,           // will be recomputed from array order on render
      component: appDef.component,
      windowOptions: appDef.windowOptions,
    };
 
    setWindows(prev => [...prev, instance]);
    useRecentApps.getState().record(appDef.id);
 
    // Advance to 'open' after mount animation (300 ms)
    if (!reducedMotion) window.setTimeout(() => {
      setWindows(prev =>
        prev.map(w => w.instanceId === instance.instanceId && w.state === 'opening' ? { ...w, state: 'open' } : w)
      );
    }, 300);
 
    return instance.instanceId;
  }, [savedLayout]);
 
  // ─── Close ──────────────────────────────────────────────────────────────
 
  const closeWindow = useCallback((instanceId: string) => {
    setWindows(prev => prev.map(w =>
      w.instanceId === instanceId ? { ...w, state: 'closing' } : w
    ));
    // Remove from array after close animation (200 ms)
    window.setTimeout(() => {
      setWindows(prev => prev.filter(w => w.instanceId !== instanceId));
    }, 200);
  }, []);
 
  // ─── Focus (bring to front) ──────────────────────────────────────────────
 
  const focusWindow = useCallback((instanceId: string) => {
    setWindows(prev => {
      const idx = prev.findIndex(w => w.instanceId === instanceId);
      if (idx === -1 || idx === prev.length - 1) return prev; // already on top
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.push(item);
      return next;
    });
  }, []);
 
  // ─── Minimize ────────────────────────────────────────────────────────────
 
  const minimizeWindow = useCallback((instanceId: string) => {
    setWindows(prev =>
      prev.map(w => w.instanceId === instanceId && w.state !== 'minimized' && w.state !== 'closing'
        ? { ...w, state: 'minimized', restoreState: w.state === 'maximized' ? 'maximized' : 'open' }
        : w)
    );
  }, []);
 
  // ─── Maximize / Restore ──────────────────────────────────────────────────
 
  const toggleMaximize = useCallback((instanceId: string) => {
    setWindows(prev =>
      prev.map(w => {
        if (w.instanceId !== instanceId || w.state === 'closing' || w.state === 'minimized') return w;
        const newState: WindowState = w.state === 'maximized' ? 'open' : 'maximized';
        return { ...w, state: newState, snap: w.state === 'maximized' ? w.snap : undefined };
      })
    );
  }, []);
 
  // ─── Unminimize ──────────────────────────────────────────────────────────
 
  const unminimizeWindow = useCallback((instanceId: string) => {
    setWindows(prev => {
      const target = prev.find(w => w.instanceId === instanceId);
      if (target?.state !== 'minimized') return prev;
      return prev.map(w => w === target ? { ...w, state: w.restoreState ?? 'open', restoreState: undefined } : w);
    });
    focusWindow(instanceId);
  }, [focusWindow]);
 
  // ─── Update geometry (called by Window on drag / resize end) ─────────────
 
  const updateWindowGeometry = useCallback((
    instanceId: string,
    position: { x: number; y: number },
    size: { width: number; height: number },
    appId: string,
  ) => {
    if (useStiyaSettings.getState().preferences.rememberWindows) {
      savedLayout.current = { ...savedLayout.current, [appId]: { position, size } };
      writeWindowGeometry(savedLayout.current);
    }
    setWindows(prev => prev.map(w => w.instanceId === instanceId ? { ...w, position, size, snap: undefined, state: w.state === 'maximized' ? 'open' : w.state } : w));
  }, [savedLayout]);

  const snapWindow = useCallback((instanceId: string, target: SnapTarget) => {
    setWindows(prev => prev.map(w => {
      if (w.instanceId !== instanceId || w.state === 'closing' || w.state === 'minimized') return w;
      return target === 'maximize' ? { ...w, state: 'maximized', snap: undefined } : { ...w, state: 'open', snap: target };
    }));
  }, []);

  useEffect(() => {
    let frame = 0;
    function fitWindows() {
      frame = 0;
      const area = viewportSize();
      setWindows(previous => previous.map(window => {
        const { position, size } = fitGeometry(window, area);
        const validSnap = area.width / 2 >= (window.windowOptions?.minWidth ?? 300)
          && area.height >= (window.windowOptions?.minHeight ?? 200);
        return { ...window, position, size, snap: validSnap ? window.snap : undefined };
      }));
    }
    function scheduleFit() {
      if (!frame) frame = requestAnimationFrame(fitWindows);
    }
    window.addEventListener('resize', scheduleFit);
    return () => {
      window.removeEventListener('resize', scheduleFit);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
 
  // ─── Queries ─────────────────────────────────────────────────────────────
 
  const getInstancesForApp = useCallback((appId: string) => {
    return windows.filter(w => w.appId === appId && w.state !== 'closing');
  }, [windows]);
 
  const hasHiddenDesktopWindows = windows.some(window => window.state === 'minimized' && desktopHidden.has(window.instanceId));
  const toggleDesktop = useCallback(() => {
    const visible = windows.filter(window => window.state !== 'minimized' && window.state !== 'closing');
    if (visible.length > 0) {
      const ids = new Set(visible.map(window => window.instanceId));
      setDesktopHidden(previous => new Set([...previous].filter(id => windows.some(window => window.instanceId === id)).concat([...ids])));
      setWindows(previous => previous.map(window => ids.has(window.instanceId) && window.state !== 'closing' && window.state !== 'minimized'
        ? { ...window, state: 'minimized', restoreState: window.state === 'maximized' ? 'maximized' : 'open' }
        : window));
    } else if (hasHiddenDesktopWindows) {
      setWindows(previous => previous.map(window => window.state === 'minimized' && desktopHidden.has(window.instanceId)
        ? { ...window, state: window.restoreState ?? 'open', restoreState: undefined }
        : window));
      setDesktopHidden(new Set());
    }
  }, [windows, desktopHidden, hasHiddenDesktopWindows]);

  // Assign computed z-index from array position for rendering
  const windowsWithZ = useMemo(() => windows.map((w, i) => ({ ...w, zIndex: 100 + i })), [windows]);
 
  return useMemo(() => ({
    windows: windowsWithZ,
    openWindow,
    closeWindow,
    focusWindow,
    minimizeWindow,
    toggleMaximize,
    unminimizeWindow,
    updateWindowGeometry,
    getInstancesForApp,
    snapWindow,
    hasHiddenDesktopWindows,
    toggleDesktop,
  }), [windowsWithZ, openWindow, closeWindow, focusWindow, minimizeWindow, toggleMaximize, unminimizeWindow, updateWindowGeometry, getInstancesForApp, snapWindow, hasHiddenDesktopWindows, toggleDesktop]);
}
 
export type WindowManager = ReturnType<typeof useWindowManager>;