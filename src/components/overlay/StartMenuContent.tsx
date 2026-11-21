import { AppIcon } from '../AppIcon';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, ClockCounterClockwiseIcon, PushPinIcon, SquaresFourIcon } from '@phosphor-icons/react';
import type { AppDefinition } from '../../types';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { useRecentApps } from '../../store/useRecentApps';
import RssGrid from '../RssGrid';
import { useStartSearch } from './useStartSearch';
import './startNavigation.css';

type View = 'home' | 'apps' | 'recent';

export function StartMenuContent({ allApps, onAppClick, onClose }: {
  allApps: Record<string, AppDefinition>;
  onAppClick: (appId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('home');
  const input = useRef<HTMLInputElement>(null);
  const resultsList = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const allAppsButton = useRef<HTMLButtonElement>(null);
  const recentButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<'heading' | 'all' | 'recent' | null>(null);
  const positions = useRef<Record<View, number>>({ home: 0, apps: 0, recent: 0 });
  const savedPins = useStiyaSettings(state => state.preferences.startPinnedApps);
  const recentIds = useRecentApps(state => state.items);
  const apps = Object.values(allApps);
  const defaultPins = apps.slice(0, 18).map(app => app.id);
  const pins = savedPins ?? defaultPins;
  const pinnedApps = pins.flatMap(id => Object.hasOwn(allApps, id) ? [allApps[id]] : []);
  const recentApps = recentIds.flatMap(id => Object.hasOwn(allApps, id) ? [allApps[id]] : []);
  const groups = [...apps].sort((a, b) => a.name.localeCompare(b.name)).reduce<Record<string, AppDefinition[]>>((grouped, app) => {
    const letter = app.name[0]?.toUpperCase() ?? '#';
    (grouped[letter] ??= []).push(app);
    return grouped;
  }, {});
  const term = query.trim();
  const scoped = /^(apps|settings|notes):\s*(.*)$/i.exec(term);
  const scope = scoped?.[1].toLowerCase();
  const results = useStartSearch(allApps, scoped ? scoped[2] : term, onClose)
    .filter(result => !scope || result.group.toLowerCase() === scope)
    .slice(0, 18);

  useEffect(() => { input.current?.focus(); }, []);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = positions.current[view];
    const target = focusTarget.current;
    if (target === 'all') allAppsButton.current?.focus({ preventScroll: true });
    if (target === 'recent') recentButton.current?.focus({ preventScroll: true });
    if (target === 'heading') heading.current?.focus({ preventScroll: true });
    focusTarget.current = null;
  }, [view]);

  function openApp(id: string) {
    onAppClick(id);
    onClose();
  }

  function togglePin(id: string) {
    const settings = useStiyaSettings.getState();
    const current = settings.preferences.startPinnedApps ?? defaultPins;
    const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
    settings.update('startPinnedApps', next);
  }

  function changeView(next: View) {
    if (next === view) return;
    if (scroll.current) positions.current[view] = scroll.current.scrollTop;
    focusTarget.current = next === 'home' ? 'all' : view === 'recent' && next === 'apps' ? 'recent' : 'heading';
    setView(next);
  }

  function goBack() {
    changeView(view === 'recent' ? 'apps' : 'home');
  }

  function handleKeys(event: KeyboardEvent) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (!query && view !== 'home' && (event.key === 'Escape' || (event.altKey && event.key === 'ArrowLeft'))) {
      event.stopPropagation();
      event.preventDefault();
      goBack();
      return;
    }
    if (event.key === 'Escape' && query) {
      event.stopPropagation();
      event.preventDefault();
      setQuery('');
      input.current?.focus();
      return;
    }
    if (event.target === input.current && event.key === 'Enter' && results[0]) {
      event.preventDefault();
      results[0].open();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(resultsList.current?.querySelectorAll('button') ?? []);
    const focused = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (!buttons.length || (event.target !== input.current && focused < 0)) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && focused === 0) input.current?.focus();
    else {
      const index = focused < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1)
        : Math.min(buttons.length - 1, focused + (event.key === 'ArrowDown' ? 1 : -1));
      buttons[index]?.focus();
    }
  }

  return <div className="flex flex-col h-full min-h-0" onKeyDown={handleKeys}>
    <div className="px-6 pt-5 pb-3 shrink-0">
      <div className="flex items-center gap-2 bg-white/50 border border-gray-200/60 rounded-full px-4 py-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input ref={input} type="search" aria-label="System search" placeholder="Search apps, settings, and notes" title="Filter with apps:, settings:, or notes:" value={query}
          onChange={event => { setQuery(event.target.value); if (scroll.current) scroll.current.scrollTop = 0; }}
          className="flex-1 min-w-0 bg-transparent outline-none text-sm text-gray-800 placeholder-gray-400" />
      </div>
    </div>

    <div ref={scroll} className="flex-1 min-h-0 overflow-y-auto px-6 pb-5" style={{ scrollbarWidth: 'none' }}>
      {term ? <>
        <p className="text-sm font-medium text-gray-600 mb-3">Results</p>
        {results.length === 0 ? <p className="text-sm text-gray-400 text-center py-8">No matching apps, settings, or notes</p>
          : <div className="space-y-0.5" ref={resultsList}>
            {results.map(result => <button type="button" key={result.group + result.id} onClick={result.open}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/60 focus-visible:bg-white/60 transition-colors text-left">
              <AppIcon src={result.icon} alt="" className="w-9 h-9 shrink-0" />
              <span className="text-sm text-gray-800 truncate flex-1">{result.name}</span>
              <span className="text-xs text-gray-500">{result.group}</span>
            </button>)}
          </div>}
      </> : view === 'home' ? <>
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-medium text-gray-600">Pinned</p>
          <button type="button" ref={allAppsButton} onClick={() => changeView('apps')} className="stiya-start-nav text-gray-700">
            <SquaresFourIcon size={15} aria-hidden />All apps <ArrowRightIcon size={13} aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-1">
          {pinnedApps.map(app => <button type="button" key={app.id} onClick={() => openApp(app.id)}
            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-white/60 transition-colors min-w-0">
            <AppIcon src={app.icon} alt="" className="w-10 h-10" />
            <span className="text-xs text-gray-800 text-center line-clamp-1 w-full">{app.name}</span>
          </button>)}
        </div>
        {pinnedApps.length === 0 && <p className="text-sm text-gray-500">Pin an app from All apps.</p>}
        <p className="text-sm font-medium text-gray-600 mt-5 mb-2">Spotlights</p>
        <RssGrid />
      </> : <>
        <div className="stiya-start-subview-header flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-2">
          <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-gray-700">{view === 'apps' ? 'All apps' : 'Recently opened'}</h2>
          <div className="flex items-center gap-1.5">
            {view === 'apps' ? <button type="button" ref={recentButton} aria-label="Recent" onClick={() => changeView('recent')} className="stiya-start-nav text-gray-700">
              <ClockCounterClockwiseIcon size={15} aria-hidden />Recent
              {recentApps.length > 0 && <span className="stiya-start-nav-count" aria-hidden>{recentApps.length}</span>}
            </button>
              : recentApps.length > 0 && <button type="button" onClick={() => useRecentApps.getState().clear()}
                className="stiya-start-nav text-gray-700">Clear history</button>}
            <button type="button" onClick={goBack} className="stiya-start-nav text-gray-700"
              title={'Back to ' + (view === 'recent' ? 'All apps' : 'Start') + ' (Alt+Left)'}>
              <ArrowLeftIcon size={15} aria-hidden />Back
            </button>
          </div>
        </div>
        {view === 'apps' ? Object.entries(groups).map(([letter, list]) => <div key={letter} className="mb-3">
          <p className="text-xs font-semibold text-gray-950 px-3 py-2">{letter}</p>
          {list.map(app => <div key={app.id} className="relative group mb-2">
            <button type="button" onClick={() => openApp(app.id)} className="w-full flex items-center gap-3 px-3 py-2 pr-11 rounded-xl hover:bg-white/60 transition-colors text-left">
              <AppIcon src={app.icon} alt="" className="w-10 h-10" />
              <span className="text-sm text-gray-800">{app.name}</span>
            </button>
            <button type="button" aria-pressed={pins.includes(app.id)} aria-label={'Pin ' + app.name + ' to Start'}
              title={pins.includes(app.id) ? 'Unpin from Start' : 'Pin to Start'} onClick={() => togglePin(app.id)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-gray-600 hover:bg-white/70 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
              <PushPinIcon size={16} weight={pins.includes(app.id) ? 'fill' : 'regular'} aria-hidden />
            </button>
          </div>)}
        </div>) : recentApps.length > 0 ? recentApps.map(app => <button type="button" key={app.id} onClick={() => openApp(app.id)}
          className="w-full flex items-center gap-3 px-3 py-2 mb-2 rounded-xl hover:bg-white/60 transition-colors text-left">
          <AppIcon src={app.icon} alt="" className="w-10 h-10" /><span className="text-sm text-gray-800">{app.name}</span>
        </button>) : <p className="text-sm text-gray-400 text-center py-8">Recently opened apps will appear here.</p>}
      </>}
    </div>
  </div>;
}
