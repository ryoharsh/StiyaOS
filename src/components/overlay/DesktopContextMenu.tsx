import { cloneElement, isValidElement, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import {
  AppWindowIcon, ArrowClockwiseIcon, BrainIcon, CheckIcon, DesktopIcon, FilePlusIcon, FolderPlusIcon,
  GearIcon, GithubLogoIcon, ImageIcon, MagnifyingGlassIcon, PlayIcon, PushPinIcon, SquaresFourIcon, TerminalWindowIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import { useAppManager } from '../../context/useAppManager';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { newNote, nextNoteName, useNotesStore } from '../../apps/notepad/notesStore';
import { wallpapers } from '../desktop/wallpapers';
import type { ContextMenuPosition } from '../../types';

interface Props {
  position: ContextMenuPosition;
  onClose: () => void;
  onSearch: () => void;
  onArrangeIcons: () => void;
}

export function DesktopContextMenu({ position, onClose, onSearch, onArrangeIcons }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const { openApp, openAssistant, allApps, defaultPinnedApps, windowManager } = useAppManager();
  const { desktopIcons, pinnedApps } = useStiyaSettings(state => state.preferences);
  const shortcut = position.appId ? allApps[position.appId] : undefined;
  const pinned = (pinnedApps ?? defaultPinnedApps).includes(shortcut?.id ?? '');
  const hasVisibleWindows = windowManager.windows.some(window => window.state !== 'minimized' && window.state !== 'closing');

  useLayoutEffect(() => {
    const panel = menu.current;
    if (!panel) return;
    function place() {
      if (!panel) return;
      panel.style.left = Math.max(6, Math.min(position.x, window.innerWidth - panel.offsetWidth - 6)) + 'px';
      panel.style.top = Math.max(6, Math.min(position.y, window.innerHeight - panel.offsetHeight - 6)) + 'px';
    }
    place();
    panel.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [position]);

  function openNewNote() {
    const app = allApps.notepad;
    if (!app || !isValidElement<{ initialNoteId?: string }>(app.component)) return;
    const notes = useNotesStore.getState();
    const note = newNote(nextNoteName(notes.files, 'txt'));
    notes.setFiles(files => [...files, note]);
    windowManager.openWindow({ ...app, component: cloneElement(app.component, { initialNoteId: note.id }) });
  }

  function openFolderCreation() {
    const app = allApps.explorer;
    if (app && isValidElement<{ initialCreateFolder: boolean }>(app.component)) {
      windowManager.openWindow({ ...app, component: cloneElement(app.component, { initialCreateFolder: true }) });
    }
  }

  function openPersonalization() {
    const app = allApps.settings;
    if (app && isValidElement<{ initialSection: 'personalization' }>(app.component)) {
      windowManager.openWindow({ ...app, component: cloneElement(app.component, { initialSection: 'personalization' }) });
    }
  }

  function nextWallpaper() {
    const store = useStiyaSettings.getState();
    const index = wallpapers.findIndex(item => item.id === store.preferences.wallpaper);
    store.update('wallpaper', wallpapers[(index + 1) % wallpapers.length].id);
  }

  function togglePin(id: string) {
    const store = useStiyaSettings.getState();
    const ids = store.preferences.pinnedApps ?? defaultPinnedApps;
    store.update('pinnedApps', ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    if (items.length === 0) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (Math.max(index, event.key === 'ArrowDown' ? -1 : 0) + delta + items.length) % items.length;
    items[next].focus();
  }

  const groups = [
    ...(shortcut ? [[
      { label: 'Open ' + shortcut.name, icon: PlayIcon, action: () => openApp(shortcut.id) },
      { label: pinned ? 'Unpin from taskbar' : 'Pin to taskbar', icon: PushPinIcon, action: () => togglePin(shortcut.id) },
    ]] : []),
    [
      { label: 'Ask StiyaAI', icon: BrainIcon, action: openAssistant },
      { label: 'Search Stiya', icon: MagnifyingGlassIcon, action: onSearch },
    ],
    [
      { label: 'New folder in Files', icon: FolderPlusIcon, action: openFolderCreation },
      { label: 'New note', icon: FilePlusIcon, action: openNewNote },
      { label: 'Open Terminal', icon: TerminalWindowIcon, action: () => openApp('terminal') },
    ],
    [
      ...(hasVisibleWindows || windowManager.hasHiddenDesktopWindows ? [{
        label: hasVisibleWindows ? 'Show desktop' : 'Restore windows', icon: AppWindowIcon, action: windowManager.toggleDesktop,
      }] : []),
      { label: 'Arrange desktop icons', icon: ArrowClockwiseIcon, action: onArrangeIcons },
      { label: 'Desktop icons', icon: SquaresFourIcon, checked: desktopIcons, action: () => {
        const store = useStiyaSettings.getState();
        store.update('desktopIcons', !store.preferences.desktopIcons);
      } },
      { label: 'Next wallpaper', icon: ImageIcon, action: nextWallpaper },
    ],
    [
      { label: 'Settings', icon: GearIcon, action: () => openApp('settings') },
      { label: 'Personalization', icon: DesktopIcon, action: openPersonalization },
    ],
    [
      { label: 'GitHub', icon: GithubLogoIcon, action: () => openApp('github') },
      { label: 'Hire Me', icon: UserCircleIcon, action: () => openApp('developer') },
    ],
  ];

  return <div ref={menu} data-stiya-panel="contextMenu" role="menu" aria-label="Desktop context menu"
    className="fixed z-50000 w-[min(15rem,96vw)] max-h-[96vh] overflow-y-auto bg-gray-950/55 backdrop-blur-xl rounded-xl shadow-2xl p-1.5 border border-white/15 pointer-events-auto win11-open"
    onKeyDown={navigate} onContextMenu={event => event.preventDefault()}>
    {groups.map(group => <div key={group[0].label} role="group" className="not-first:mt-1 not-first:pt-1 not-first:border-t not-first:border-white/15">
      {group.map(item => {
        const Icon = item.icon;
        const checked = 'checked' in item ? item.checked : undefined;
        return <button type="button" key={item.label} role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={checked}
          className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 text-[13px] text-white rounded-lg hover:bg-white/20 focus-visible:bg-white/20 focus-visible:outline-none"
          onClick={() => { onClose(); item.action(); }}>
          <Icon size={16} className="shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{item.label}</span>
          {checked && <CheckIcon size={15} aria-hidden />}
        </button>;
      })}
    </div>)}
  </div>;
}
