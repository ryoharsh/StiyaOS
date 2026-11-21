import { AppIcon } from '../AppIcon';
import React, { Suspense, memo, useCallback, useEffect, useRef, useState } from 'react';
import type { WindowInstance } from '../../types';
import { WindowChromeContext } from './windowChrome';
import { snapAt, type SnapTarget } from './windowGeometry';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import type { WindowManager } from '../../hooks/useWindowManager';
import { motion, useReducedMotion } from 'framer-motion';

// Inline minimal SVG icons
const IconMin = () => (
  <svg width="10" height="2" viewBox="0 0 10 2" fill="currentColor">
    <rect width="10" height="2" rx="1"/>
  </svg>
);
const IconMax = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="1" y="1" width="8" height="8" rx="1.5"/>
  </svg>
);
const IconClose = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <line x1="1.5" y1="1.5" x2="8.5" y2="8.5"/>
    <line x1="8.5" y1="1.5" x2="1.5" y2="8.5"/>
  </svg>
);

interface WindowProps {
  instance: WindowInstance;
  manager: WindowManager;
  constraintEl: HTMLElement | null;
}

export const Window = memo(function Window({ instance, manager, constraintEl }: WindowProps) {
  const { instanceId, appId, name, icon, state, position, size, zIndex, component, windowOptions, snap } = instance;

  const { updateWindowGeometry, snapWindow } = manager;
  const preview = useRef<HTMLDivElement>(null);
  const elRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [isManipulating, setIsManipulating] = useState(false);
  const reducedMotion = useStiyaSettings(store => store.preferences.reducedMotion);
  const systemReducedMotion = useReducedMotion();

  // Core references for drag & resize operations
  const dragRef = useRef<{ startMouseX: number; startMouseY: number; startElX: number; startElY: number; detached: boolean; tiled: boolean; anchor: number } | null>(null);
  const resizeRef = useRef<{ edge: string; startW: number; startH: number; startElX: number; startElY: number; startMouseX: number; startMouseY: number } | null>(null);

  const livePos = useRef<{ x: number; y: number }>({ ...position });
  const liveSize = useRef<{ width: number; height: number }>({ ...size });

  // Sync state back to refs if altered from outside
  useEffect(() => { livePos.current = { ...position }; }, [position]);
  useEffect(() => { liveSize.current = { ...size }; }, [size]);

  // ─── Global Event Handlers for Global Security ───────────────────────────
  
  useEffect(() => {
    let frame = 0;
    let pendingMove: PointerEvent | null = null;
    let target: SnapTarget | undefined;
    const getTarget = (e: PointerEvent) => {
      if (!constraintEl || !useStiyaSettings.getState().preferences.snapWindows) return undefined;
      return snapAt(e.clientX, e.clientY, { width: constraintEl.clientWidth, height: constraintEl.clientHeight }, windowOptions?.minWidth ?? 300, windowOptions?.minHeight ?? 200);
    };
    const showPreview = (next?: SnapTarget) => {
      if (target === next || !preview.current) return;
      target = next;
      if (next) preview.current.dataset.side = next;
      else delete preview.current.dataset.side;
    };
    const applyPointerMove = (e: PointerEvent) => {
      // 1. Handle Active Dragging
      if (dragRef.current && elRef.current) {
        const dx = e.clientX - dragRef.current.startMouseX;
        const dy = e.clientY - dragRef.current.startMouseY;

        const drag = dragRef.current;
        if (!drag.detached && Math.abs(dx) + Math.abs(dy) < 4) return;
        if (drag.tiled && !drag.detached) {
          drag.startElX = drag.startMouseX - liveSize.current.width * drag.anchor;
          drag.startElY = drag.startMouseY - 14;
          elRef.current.style.width = liveSize.current.width + 'px';
          elRef.current.style.height = liveSize.current.height + 'px';
        }
        drag.detached = true;
        let newX = drag.startElX + dx;
        let newY = drag.startElY + dy;
        showPreview(getTarget(e));

        if (constraintEl) {
          const { clientWidth: cw, clientHeight: ch } = constraintEl;
          newX = Math.max(0, Math.min(newX, cw - liveSize.current.width));
          newY = Math.max(0, Math.min(newY, ch - liveSize.current.height));
        }

        livePos.current = { x: newX, y: newY };
        elRef.current.style.left = `${newX}px`;
        elRef.current.style.top = `${newY}px`;
      }

      // 2. Handle Active Resizing
      if (resizeRef.current && elRef.current) {
        const { edge, startW, startH, startElX, startElY, startMouseX, startMouseY } = resizeRef.current;
        const dx = e.clientX - startMouseX;
        const dy = e.clientY - startMouseY;
        const minWidth = Math.min(constraintEl?.clientWidth ?? startW, windowOptions?.minWidth ?? 300);
        const minHeight = Math.min(constraintEl?.clientHeight ?? startH, windowOptions?.minHeight ?? 200);

        const farX = startElX + startW;
        const farY = startElY + startH;
        const maxWidth = Math.max(minWidth, edge.includes('w') ? farX : (constraintEl?.clientWidth ?? Infinity) - startElX);
        const maxHeight = Math.max(minHeight, edge.includes('n') ? farY : (constraintEl?.clientHeight ?? Infinity) - startElY);
        let newW = liveSize.current.width;
        let newH = liveSize.current.height;

        if (edge.includes('e')) {
          newW = Math.min(maxWidth, Math.max(minWidth, startW + dx));
        } else if (edge.includes('w')) {
          newW = Math.min(maxWidth, Math.max(minWidth, startW - dx));
          livePos.current.x = startElX + startW - newW;
          elRef.current.style.left = livePos.current.x + 'px';
        }

        if (edge.includes('s')) {
          newH = Math.min(maxHeight, Math.max(minHeight, startH + dy));
        } else if (edge.includes('n')) {
          newH = Math.min(maxHeight, Math.max(minHeight, startH - dy));
          livePos.current.y = startElY + startH - newH;
          elRef.current.style.top = livePos.current.y + 'px';
        }

        liveSize.current = { width: newW, height: newH };
        elRef.current.style.width = `${newW}px`;
        elRef.current.style.height = `${newH}px`;
      }
    };

    const flushMove = () => {
      frame = 0;
      if (pendingMove) applyPointerMove(pendingMove);
      pendingMove = null;
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId.current) return;
      pendingMove = e;
      if (!frame) frame = requestAnimationFrame(flushMove);
    };

    const handleGlobalPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId.current) return;
      if (frame) cancelAnimationFrame(frame);
      flushMove();
      pointerId.current = null;
      const drag = dragRef.current;
      const resizing = resizeRef.current;
      dragRef.current = null;
      resizeRef.current = null;
      setIsManipulating(false);
      const next = drag?.detached && e.type === 'pointerup' ? getTarget(e) : undefined;
      showPreview();
      if (next && elRef.current) {
        const style = elRef.current.style;
        style.left = next === 'right' ? '50%' : '0';
        style.top = '0';
        style.width = next === 'maximize' ? '100%' : '50%';
        style.height = '100%';
        livePos.current = { ...position };
        snapWindow(instanceId, next);
      } else if (drag?.detached || resizing) {
        updateWindowGeometry(instanceId, livePos.current, liveSize.current, appId);
      }
    };

    // Attach to document directly so event never drops if browser gets fast mouse updates
    if (!isManipulating) return;
    document.addEventListener('pointermove', handleGlobalPointerMove);
    document.addEventListener('pointerup', handleGlobalPointerUp);
    document.addEventListener('pointercancel', handleGlobalPointerUp);
    document.addEventListener('lostpointercapture', handleGlobalPointerUp);

    return () => {
      document.removeEventListener('pointermove', handleGlobalPointerMove);
      document.removeEventListener('pointerup', handleGlobalPointerUp);
      document.removeEventListener('pointercancel', handleGlobalPointerUp);
      document.removeEventListener('lostpointercapture', handleGlobalPointerUp);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [appId, constraintEl, instanceId, isManipulating, position, snapWindow, updateWindowGeometry, windowOptions]);

  // ─── Pointer Down Handlers ───────────────────────────────────────────────

  const onTitleBarPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 || pointerId.current !== null) return;
    if ((e.target as HTMLElement).closest('button')) return;
    
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerId.current = e.pointerId;
    setIsManipulating(true);
    dragRef.current = {
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startElX: livePos.current.x,
      startElY: livePos.current.y,
      detached: false,
      tiled: Boolean(snap) || state === 'maximized',
      anchor: Math.max(0, Math.min(1, (e.clientX - (elRef.current?.offsetLeft ?? 0)) / (elRef.current?.offsetWidth || 1))),
    };
  }, [snap, state]);

  const onResizePointerDown = useCallback((e: React.PointerEvent, edge: string) => {
    if (e.button !== 0 || pointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerId.current = e.pointerId;
    setIsManipulating(true);

    resizeRef.current = {
      edge,
      startW: liveSize.current.width,
      startH: liveSize.current.height,
      startElX: livePos.current.x,
      startElY: livePos.current.y,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
    };
  }, []);

  const onTitleBarDblClick = useCallback(() => {
    manager.toggleMaximize(instanceId);
  }, [instanceId, manager]);

  const isMaximized = state === 'maximized' || state === 'minimized' && instance.restoreState === 'maximized';
  const close = () => manager.closeWindow(instanceId);
  const controls = (
    <div className="flex items-center gap-1.5">
      <button
        className="w-5 h-5 rounded-full bg-yellow-500 hover:bg-yellow-600 flex items-center justify-center text-white transition-colors"
        onClick={() => manager.minimizeWindow(instanceId)}
        aria-label="Minimize"
      >
        <IconMin />
      </button>
      <button
        className="w-5 h-5 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center text-white transition-colors"
        onClick={() => manager.toggleMaximize(instanceId)}
        aria-label={isMaximized ? 'Restore window' : 'Maximize'}
      >
        <IconMax />
      </button>
      <button
        className="w-5 h-5 rounded-full bg-red-400 hover:bg-red-500 flex items-center justify-center text-white transition-colors"
        onClick={close}
        aria-label="Close"
      >
        <IconClose />
      </button>
    </div>
  );
  const loading = (
    <div className="flex flex-col items-center justify-center h-full gap-3 bg-white">
      <div className="w-8 h-8 border-2 border-gray-200 border-t-indigo-500 rounded-full animate-spin" />
      <p className="text-gray-500 text-xs">Loading {name}.</p>
    </div>
  );

  const windowStyle: React.CSSProperties = isMaximized || snap
    ? { position: 'absolute', left: !isMaximized && snap === 'right' ? '50%' : 0, top: 0, width: isMaximized ? '100%' : '50%', height: '100%', zIndex }
    : { position: 'absolute', left: position.x, top: position.y, width: size.width, height: size.height, zIndex };

  return (<>
    <div ref={preview} className="stiya-window-snap-preview" style={{ zIndex: zIndex + 1 }} aria-hidden />
    <motion.div
      ref={elRef}
      data-window-id={instanceId}
      data-manipulating={isManipulating}
      data-window-state={state}
      inert={state === 'minimized' || state === 'closing'}
      aria-hidden={state === 'minimized' || state === 'closing'}
      initial={{ opacity: 0, scale: .94, y: 12 }}
      animate={{
        opacity: state === 'minimized' || state === 'closing' ? 0 : 1,
        scale: state === 'minimized' ? .82 : state === 'closing' ? .96 : 1,
        y: state === 'minimized' ? 48 : state === 'closing' ? 8 : 0,
        visibility: 'visible',
        transitionEnd: { visibility: state === 'minimized' ? 'hidden' : 'visible' },
      }}
      transition={{ duration: reducedMotion || systemReducedMotion ? 0 : state === 'closing' ? .16 : .24, ease: [.22, 1, .36, 1] }}
      data-window-layout={isMaximized ? 'maximized' : snap ?? 'floating'}
      className={[
        'window-app flex flex-col bg-white/90 backdrop-blur-2xl rounded-xl shadow-2xl overflow-hidden select-none',
      ].join(' ')}
      style={windowStyle}
      onPointerDown={() => manager.focusWindow(instanceId)}
    >
      {/* ─── Title Bar ─────────────────────────────────────────────────── */}
      {!windowOptions?.hideTitleBar && (
        <div
          className="title-bar flex items-center justify-between h-9 bg-white/40 border-b border-gray-200/60 px-2 flex-shrink-0 cursor-default select-none"
          title="Drag to a screen edge to snap"
          onPointerDown={onTitleBarPointerDown}
          onDoubleClick={onTitleBarDblClick}
        >
          <div className="flex items-center gap-2 pointer-events-none">
            <AppIcon src={icon} alt={name} width={16} height={16} className="rounded" />
            <span className="text-xs font-medium text-gray-700">{name}</span>
          </div>

          {!windowOptions?.customControls && controls}
        </div>
      )}

      {/* ─── Content Area ────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden relative" data-window-preview-content>
        {isManipulating && <div className="absolute inset-0 z-50 bg-transparent" />}
        
        {state === 'opening' ? loading : (
          <Suspense fallback={loading}>
            {windowOptions?.hideTitleBar && windowOptions.customControls ? (
              <WindowChromeContext.Provider value={{ instanceId, controls, titlePointerDown: onTitleBarPointerDown, toggleMaximize: onTitleBarDblClick, close, maximized: isMaximized }}>
                {component}
              </WindowChromeContext.Provider>
            ) : component}
          </Suspense>
        )}
      </div>

      {/* ─── Full 8-Axis Windows Resize Handles ──────────────────────────── */}
      {!isMaximized && !snap && (
        <>
          {/* Borders */}
          <div className="absolute top-1 bottom-1 right-0 w-1.5 cursor-ew-resize z-40" onPointerDown={(e) => onResizePointerDown(e, 'e')} />
          <div className="absolute top-1 bottom-1 left-0 w-1.5 cursor-ew-resize z-40" onPointerDown={(e) => onResizePointerDown(e, 'w')} />
          <div className="absolute bottom-0 left-1 right-1 h-1.5 cursor-ns-resize z-40" onPointerDown={(e) => onResizePointerDown(e, 's')} />
          <div className="absolute top-0 left-1 right-1 h-1.5 cursor-ns-resize z-40" onPointerDown={(e) => onResizePointerDown(e, 'n')} />

          {/* Corners */}
          <div className="absolute top-0 right-0 w-3 h-3 cursor-ne-resize z-50" onPointerDown={(e) => onResizePointerDown(e, 'ne')} />
          <div className="absolute top-0 left-0 w-3 h-3 cursor-nw-resize z-50" onPointerDown={(e) => onResizePointerDown(e, 'nw')} />
          <div className="absolute bottom-0 right-0 w-3 h-3 cursor-se-resize z-50" onPointerDown={(e) => onResizePointerDown(e, 'se')} />
          <div className="absolute bottom-0 left-0 w-3 h-3 cursor-sw-resize z-50" onPointerDown={(e) => onResizePointerDown(e, 'sw')} />
        </>
      )}
    </motion.div>
  </>);
}, (prev, next) => {
  const pi = prev.instance;
  const ni = next.instance;
  return (
    prev.constraintEl === next.constraintEl &&
    pi.instanceId === ni.instanceId &&
    pi.state === ni.state &&
    pi.snap === ni.snap &&
    pi.zIndex === ni.zIndex &&
    pi.position.x === ni.position.x &&
    pi.position.y === ni.position.y &&
    pi.size.width === ni.size.width &&
    pi.size.height === ni.size.height
  );
});
