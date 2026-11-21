import { AppIcon } from '../AppIcon';
import { BellIcon, BrainIcon, XIcon } from '@phosphor-icons/react';
import { useDesktopNotifications } from '../../store/useDesktopNotifications';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { BatteryStatus, TaskbarPreview, WindowInstance } from '../../types';
import type { WindowManager } from '../../hooks/useWindowManager';
import type { PanelManager } from '../../hooks/usePanelManager';
import type { AppDefinition } from '../../types';
import LOGO_GRAD from '../../assets/logo_grad.png';
import { WindowThumbnail } from './WindowThumbnail';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import './taskbarPreview.css';
import { useClock } from '../../hooks/useSystemHooks';

// ─── Taskbar Preview Popup ─────────────────────────────────────────────────

interface PreviewPopupProps {
  preview: TaskbarPreview;
  showThumbnails: boolean;
  instances: WindowInstance[];
  onClose: (id: string) => void;
  onFocus: (id: string) => void;
  onHide: () => void;
  onDismiss: () => void;
  onKeepOpen: () => void;
  popupRef: React.RefObject<HTMLDivElement | null>;
}

function PreviewPopup({ preview, showThumbnails, instances, onClose, onFocus, onHide, onDismiss, onKeepOpen, popupRef }: PreviewPopupProps) {
  if (!instances.length) return null;
  const width = Math.max(1, Math.min(Math.min(instances.length, 4) * 174 + 14, window.innerWidth - 16));
  const left = Math.max(8, Math.min(preview.anchorX - width / 2, window.innerWidth - width - 8));

  return (
    <div
      id="stiya-taskbar-previews"
      role="group"
      aria-label={instances[0].name + ' window previews'}
      ref={popupRef}
      className="stiya-taskbar-previews"
      style={{ width, left, bottom: preview.bottom }}
      onPointerEnter={onKeepOpen}
      onPointerLeave={event => { if (!event.currentTarget.contains(document.activeElement)) onHide(); }}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) onHide();
      }}
    >
      {instances.map((instance, index) => {
        const title = instance.name + (instances.length > 1 ? ' · Window ' + (index + 1) : '');
        return <div key={instance.instanceId} className="stiya-taskbar-card">
          <div className="stiya-taskbar-card-heading">
            <AppIcon src={instance.icon} alt="" />
            <span title={title}>{instance.name}{instances.length > 1 && <small>{index + 1}</small>}</span>
            <button type="button" aria-label={'Close ' + title} onClick={() => onClose(instance.instanceId)}>
              <XIcon size={14} aria-hidden />
            </button>
          </div>
          <button type="button" className="stiya-taskbar-card-open" aria-label={'Switch to ' + title}
            onClick={() => { onFocus(instance.instanceId); onDismiss(); }}>
            {showThumbnails ? <WindowThumbnail instance={instance} /> : <span className="stiya-taskbar-switch-label">Switch to window</span>}
            {instance.state === 'minimized' && <span className="stiya-taskbar-minimized">Minimized</span>}
          </button>
        </div>;
      })}
    </div>
  );
}

// ─── Single Taskbar Icon ───────────────────────────────────────────────────

interface TaskbarIconProps {
  app: AppDefinition;
  isRunning: boolean;
  instanceCount: number;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onHover: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPreviewKey: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  previewOpen: boolean;
  onLeave: () => void;
}

const TaskbarIcon = memo(function TaskbarIcon({
  app, isRunning, instanceCount, onClick, onHover, onLeave, onPreviewKey, previewOpen,
}: TaskbarIconProps) {
  return (
    <button type="button"
      className="relative flex items-center justify-center w-10 h-10 mx-0.5 rounded-xl transition-all duration-150 hover:scale-110 hover:-translate-y-0.5 active:scale-95"
      onClick={onClick}
      onPointerEnter={onHover}
      onPointerLeave={onLeave}
      onKeyDown={onPreviewKey}
      aria-label={app.name}
      aria-expanded={isRunning ? previewOpen : undefined}
      aria-controls={previewOpen ? "stiya-taskbar-previews" : undefined}
      title={app.name}
    >
      <AppIcon src={app.icon} alt="" className="size-9" draggable={false} />
      {isRunning && (
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
          {Array.from({ length: Math.min(instanceCount, 3) }).map((_, i) => (
            <div key={i} className="w-1 h-1 rounded-full bg-white/80" />
          ))}
        </div>
      )}
    </button>
  );
});

// ─── Battery Icon ──────────────────────────────────────────────────────────

function BatteryDisplay({ battery }: { battery: BatteryStatus | null }) {
  if (!battery) return null;
  const pct = Math.round(battery.level);
  const barColor = pct > 20 ? 'bg-gray-950' : 'bg-red-400';

  return (
    <div className="flex items-center gap-1 text-gray-950 text-xs">
      {battery.charging ? (
        <svg width="10" height="12" viewBox="0 0 24 24" fill="#4ade80">
          <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" />
        </svg>
      ) : (
        <div className="relative w-5 h-3 border border-gray-950 rounded-xs">
          <div className={`absolute inset-0.5 rounded-[1px] ${barColor}`} style={{ width: `${pct}%`, maxWidth: '100%' }} />
        </div>
      )}
      <span>{pct}%</span>
    </div>
  );
}

// ─── Taskbar ───────────────────────────────────────────────────────────────

interface TaskbarProps {
  taskbarApps: AppDefinition[];
  allApps: Record<string, AppDefinition>;
  windowManager: WindowManager;
  panels: PanelManager;
  battery: BatteryStatus | null;
  onOpenApp: (appId: string) => void;
  onToggleBot: () => void;
  taskbarRef: React.RefObject<HTMLDivElement>;
}

export function Taskbar({
  taskbarApps,
  allApps,
  windowManager,
  panels,
  battery,
  onOpenApp,
  onToggleBot,
  taskbarRef,
}: TaskbarProps) {
  const { taskbarAlignment, taskbarTranslucent, taskbarPreviews, taskbarAssistant, taskbarBattery, pinnedApps } = useStiyaSettings(state => state.preferences);
  const currentPins = pinnedApps?.map(id => allApps[id]).filter(Boolean) ?? taskbarApps;
  const [preview, setPreview] = useState<TaskbarPreview | null>(null);
  const previewTimeout = useRef<number | null>(null);
  const hoverTimeout = useRef<number | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLButtonElement | null>(null);

  const cancelPreviewHide = useCallback(() => {
    if (previewTimeout.current !== null) window.clearTimeout(previewTimeout.current);
    previewTimeout.current = null;
  }, []);

  const cancelPendingHover = useCallback(() => {
    if (hoverTimeout.current !== null) window.clearTimeout(hoverTimeout.current);
    hoverTimeout.current = null;
  }, []);

  const dismissPreview = useCallback(() => {
    cancelPendingHover();
    cancelPreviewHide();
    setPreview(null);
  }, [cancelPendingHover, cancelPreviewHide]);

  useEffect(() => () => {
    cancelPreviewHide();
    cancelPendingHover();
  }, [cancelPreviewHide, cancelPendingHover]);

  useEffect(() => {
    if (!preview) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !popupRef.current?.contains(event.target) && !anchor.current?.contains(event.target)) {
        dismissPreview();
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (popupRef.current?.contains(document.activeElement)) anchor.current?.focus();
      dismissPreview();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', dismissPreview);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', dismissPreview);
    };
  }, [preview, dismissPreview]);

  const showPreview = useCallback((appId: string, target: HTMLButtonElement, activation: 'hover' | 'click' | 'keyboard') => {
    cancelPendingHover();
    cancelPreviewHide();
    if (windowManager.getInstancesForApp(appId).length === 0) {
      dismissPreview();
      return;
    }
    function show() {
      if (!target.isConnected) return;
      const icon = target.getBoundingClientRect();
      const taskbar = taskbarRef.current?.getBoundingClientRect();
      anchor.current = target;
      setPreview({ appId, anchorX: icon.left + icon.width / 2, bottom: window.innerHeight - (taskbar?.top ?? icon.top) + 8 });
      if (activation === 'keyboard') requestAnimationFrame(() => {
        popupRef.current?.querySelector<HTMLButtonElement>('.stiya-taskbar-card-open')?.focus();
      });
    }
    if (activation === 'hover') {
      hoverTimeout.current = window.setTimeout(() => { hoverTimeout.current = null; show(); }, 130);
    } else show();
  }, [windowManager, taskbarRef, cancelPendingHover, cancelPreviewHide, dismissPreview]);

  const hidePreview = useCallback(() => {
    cancelPendingHover();
    cancelPreviewHide();
    previewTimeout.current = window.setTimeout(dismissPreview, 260);
  }, [cancelPendingHover, cancelPreviewHide, dismissPreview]);

  // Merge: pinned taskbar apps + any running app not already pinned
  const runningNotPinned = windowManager.windows
    .filter(w => w.state !== 'closing' && !currentPins.find(a => a.id === w.appId))
    .map(w => ({ appId: w.appId, seen: true }))
    .filter((v, i, a) => a.findIndex(x => x.appId === v.appId) === i)
    .map(({ appId }) => allApps[appId])
    .filter(Boolean);

  const displayedApps = [...currentPins, ...runningNotPinned];

  const activateWindow = useCallback((instanceId: string) => {
    windowManager.unminimizeWindow(instanceId);
  }, [windowManager]);

  const previewInstances = preview ? windowManager.getInstancesForApp(preview.appId) : [];

  function handleIconClick(appId: string, event: React.MouseEvent<HTMLButtonElement>) {
    const instances = windowManager.getInstancesForApp(appId);
    if (instances.length > 1) {
      showPreview(appId, event.currentTarget, event.detail === 0 ? 'keyboard' : 'click');
      return;
    }
    dismissPreview();
    if (instances.length) activateWindow(instances[0].instanceId);
    else onOpenApp(appId);
  }

  return (
    <>
      {preview && (taskbarPreviews || previewInstances.length > 1) && <PreviewPopup
        preview={preview}
        showThumbnails={taskbarPreviews}
        instances={previewInstances}
        popupRef={popupRef}
        onClose={windowManager.closeWindow}
        onFocus={activateWindow}
        onHide={hidePreview}
        onDismiss={dismissPreview}
        onKeepOpen={cancelPreviewHide}
      />}

      <div
        ref={taskbarRef}
        data-alignment={taskbarAlignment}
        data-translucent={taskbarTranslucent}
        className="taskbar bg-white/80 backdrop-blur-md absolute bottom-0 left-0 w-full px-4 py-2 flex items-center z-40000"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ─── Left: AI Search Bar ─── */}
        {taskbarAssistant && <button
          onClick={onToggleBot}
          data-stiya-panel-trigger="bot"
          aria-expanded={panels.isOpen('bot')}
          className="stiya-taskbar-assistant h-10 border border-gray-400 bg-white text-gray-950 px-4 flex items-center gap-2 rounded-full w-64 shadow-xl transition-colors cursor-text"
          aria-label="Ask StiyaAI"
        >
          <BrainIcon size={18} />
          <span className="text-sm opacity-80 flex-1 text-left">Ask StiyaAI…</span>
        </button>}

        {/* ─── Center: App Dock ─── */}
        <div className="stiya-taskbar-dock absolute left-1/2 -translate-x-1/2 text-gray-950 px-2 py-1.5 flex items-center gap-0.5">
          {/* Start button */}
          <button
            onClick={() => panels.togglePanel('startMenu')}
            data-stiya-panel-trigger="startMenu"
            aria-expanded={panels.isOpen('startMenu')}
            className={[
              'w-10 h-10 rounded-xl flex items-center justify-center mr-1 transition-all duration-150 bg-white',
              panels.isOpen('startMenu') ? 'bg-white' : 'hover:scale-105',
            ].join(' ')}
            aria-label="Start menu"
          >
            <img src={LOGO_GRAD} alt="Start Icon" className='p-2' />
          </button>

          {/* Divider */}
          <div className="w-px h-6 bg-gray-400 mr-1" />

          {/* App icons */}
          {displayedApps.map(app => {
            const instances = windowManager.getInstancesForApp(app.id);
            return (
              <TaskbarIcon
                key={app.id}
                app={app}
                isRunning={instances.length > 0}
                instanceCount={instances.length}
                onClick={(e) => handleIconClick(app.id, e)}
                previewOpen={preview?.appId === app.id && (taskbarPreviews ? instances.length > 0 : instances.length > 1)}
                onHover={event => { if (taskbarPreviews && (event.pointerType === 'mouse' || event.pointerType === 'pen')) showPreview(app.id, event.currentTarget, 'hover'); }}
                onPreviewKey={event => {
                  if (event.key === 'ArrowUp' && (taskbarPreviews ? instances.length > 0 : instances.length > 1)) {
                    event.preventDefault();
                    showPreview(app.id, event.currentTarget, 'keyboard');
                  }
                }}
                onLeave={hidePreview}
              />
            );
          })}
        </div>

        {/* ─── Right: System Tray ─── */}
        <div className="ml-auto flex items-center h-10 text-gray-950 overflow-hidden">
          {/* Connectivity + volume + battery */}
          <button
            onClick={() => panels.togglePanel('rightMenu')}
            data-stiya-panel-trigger="rightMenu"
            aria-label="Quick settings"
            aria-expanded={panels.isOpen('rightMenu')}
            className={[
              'flex items-center gap-3 h-full px-3 transition-colors mr-1.5 rounded-xl',
              panels.isOpen('rightMenu') ? 'bg-white' : 'hover:bg-white',
            ].join(' ')}
          >
            {/* Wifi icon */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M5 12.55a11 11 0 0 1 14.08 0" />
              <path d="M1.42 9a16 16 0 0 1 21.16 0" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <circle cx="12" cy="20" r="1" fill="currentColor" />
            </svg>
            {/* Volume icon */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" opacity="0.7" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
            {taskbarBattery && <BatteryDisplay battery={battery} />}
          </button>

          {/* Date/Time */}
          <button
            onClick={() => panels.togglePanel('dateTime')}
            data-stiya-panel-trigger="dateTime"
            aria-label="Date and calendar"
            aria-expanded={panels.isOpen('dateTime')}
            className={[
              'flex items-center gap-2 h-full px-3 text-xs transition-colors rounded-xl',
              panels.isOpen('dateTime') ? 'bg-white' : 'hover:bg-white',
            ].join(' ')}
          >
            <TaskbarClock />
          </button>

          {/* Notifications */}
          <NotificationButton panels={panels} />
        </div>
      </div>
    </>
  );
}

function TaskbarClock() {
  const { dateShort, timeShort } = useClock();
  const showDate = useStiyaSettings(state => state.preferences.taskbarDate);
  return (
    <>
      {showDate && <span className="opacity">{dateShort}</span>}
      <span className="font-medium">{timeShort}</span>
    </>
  );
}

function NotificationButton({ panels }: { panels: PanelManager }) {
  const count = useDesktopNotifications(state => state.items.length);
  const open = panels.isOpen('notifications');
  return <button type="button" onClick={() => panels.togglePanel('notifications')} aria-label="Notifications" aria-expanded={open} data-stiya-panel-trigger="notifications"
    title={count ? count + ' notifications' : 'Notifications'}
    className={'flex items-center justify-center h-full w-10 transition-colors font-semibold text-sm rounded-xl ml-1.5 hover:bg-white ' + (open ? 'bg-white' : '')}>
    <BellIcon size={17} aria-hidden />{count > 0 && <span className="ml-0.5 text-xs">{count}</span>}
  </button>;
}
