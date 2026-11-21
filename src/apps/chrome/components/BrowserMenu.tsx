import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  ArrowSquareOutIcon, BookmarkSimpleIcon, ClockCounterClockwiseIcon, CopyIcon, CornersOutIcon, DownloadSimpleIcon,
  GearIcon, GlobeIcon, MagnifyingGlassIcon, MinusIcon, PlusIcon, PrinterIcon, ShieldCheckIcon,
  SparkleIcon, SquaresFourIcon, TranslateIcon, XIcon,
} from '@phosphor-icons/react';
import { searchEngines, type SearchEngine } from '../browserState';
import { ProfileAvatar } from '../../../components/ProfileAvatar';
import { useBrowserLibrary, type BrowserCommand, type BrowserDownload } from '../browserLibrary';

export type BrowserPanel = 'downloads' | 'groups' | 'settings' | 'help';
export type MenuAction = BrowserCommand | BrowserPanel | 'translate' | 'share' | 'savePdf' | 'assistant' | 'profile' | 'fullscreen' | 'exit';

interface BrowserMenuProps {
  menuRef: Ref<HTMLElement>;
  onAction: (action: MenuAction) => void;
  onClose: () => void;
  canUsePage: boolean;
  canShare: boolean;
  canSavePdf: boolean;
  privateMode: boolean;
  zoom: number;
  profile: { name: string; avatar: string } | null;
}

export function BrowserMenu({ menuRef, onAction, onClose, canUsePage, canShare, canSavePdf, privateMode, zoom, profile }: BrowserMenuProps) {
  const heading = useRef<HTMLButtonElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const item = (label: string, action: MenuAction, icon: ReactNode, disabled = false) => (
    <button type="button" onClick={() => onAction(action)} disabled={disabled}>{icon}<span>{label}</span></button>
  );

  return (
    <aside ref={menuRef} className="stiya-browser__command" aria-label="Browser menu">
      <header>
        <div>{!privateMode && profile && <ProfileAvatar alt="Profile photo" />}<span>{privateMode ? 'Private browsing' : profile?.name || 'Stiya Browser'}</span></div>
        <button ref={heading} type="button" aria-label="Close browser menu" onClick={onClose}><XIcon size={16} /></button>
      </header>
      <div className="stiya-browser__command-scroll">
        <div className="stiya-browser__command-grid">
          {item('New tab', 'new', <PlusIcon size={17} />)}
          {item('New window', 'window', <ArrowSquareOutIcon size={17} />)}
          {item('Private window', 'privateWindow', <ShieldCheckIcon size={17} />)}
          {item('StiyaAI', 'assistant', <SparkleIcon size={17} />)}
        </div>
        <div className="stiya-browser__command-grid">
          {item('Bookmarks', 'bookmarks', <BookmarkSimpleIcon size={17} />)}
          {item('History', 'history', <ClockCounterClockwiseIcon size={17} />)}
          {item('Downloads', 'downloads', <DownloadSimpleIcon size={17} />)}
          {item('Tab groups', 'groups', <SquaresFourIcon size={17} />)}
        </div>
        <div className="stiya-browser__zoom">
          <span>Page zoom</span>
          <button type="button" aria-label="Zoom out" disabled={!canUsePage} onClick={() => onAction('zoomOut')}><MinusIcon size={16} /></button>
          <button type="button" aria-label="Reset zoom" disabled={!canUsePage} onClick={() => onAction('zoomReset')}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in" disabled={!canUsePage} onClick={() => onAction('zoomIn')}><PlusIcon size={16} /></button>
          <button type="button" aria-label="Toggle full screen" title="Full screen" onClick={() => onAction('fullscreen')}><CornersOutIcon size={16} /></button>
        </div>
        <div className="stiya-browser__command-grid">
          {item('Find in page', 'find', <MagnifyingGlassIcon size={17} />, !canUsePage)}
          {item('Print', 'print', <PrinterIcon size={17} />, !canUsePage)}
          {item('Copy page link', 'share', <CopyIcon size={17} />, !canShare)}
          {item('Save as PDF', 'savePdf', <DownloadSimpleIcon size={17} />, !canSavePdf)}
          {item('Translate with Google', 'translate', <TranslateIcon size={17} />, !canShare || privateMode)}
          {item('Browsing data', 'siteData', <ShieldCheckIcon size={17} />, privateMode)}
        </div>
        <div className="stiya-browser__command-grid">
          {item('Settings', 'settings', <GearIcon size={17} />)}
          {item('Stiya account', 'profile', <GlobeIcon size={17} />)}
          {item('Help', 'help', <GlobeIcon size={17} />)}
          {item('Close window', 'exit', <XIcon size={17} />)}
        </div>
      </div>
    </aside>
  );
}

interface BrowserToolsProps {
  panel: BrowserPanel;
  partition: string;
  group: string;
  groups: { name: string; count: number }[];
  onGroup: (group: string) => void;
  onClose: () => void;
}

export function BrowserTools({ panel, partition, group, groups, onGroup, onClose }: BrowserToolsProps) {
  const title = { downloads: 'Downloads', groups: 'Tab groups', settings: 'Browser settings', help: 'Browser help' }[panel];
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);

  return (
    <aside className="stiya-browser__library" aria-label={title}>
      <div className="stiya-browser__library-top"><strong>{title}</strong><button ref={close} type="button" className="stiya-browser__library-icon" aria-label={'Close ' + title.toLowerCase()} onClick={onClose}><XIcon size={17} /></button></div>
      <div className="stiya-browser__library-body">
        {panel === 'downloads' && <Downloads partition={partition} />}
        {panel === 'groups' && <TabGroups group={group} groups={groups} onGroup={onGroup} />}
        {panel === 'settings' && <BrowserSettings />}
        {panel === 'help' && <ul className="stiya-browser__help">
          <li><kbd>Ctrl+T</kbd> New tab</li><li><kbd>Ctrl+N</kbd> New window</li><li><kbd>Ctrl+Shift+N</kbd> Private window</li>
          <li><kbd>Ctrl+D</kbd> Bookmark page</li><li><kbd>Ctrl+H</kbd> History</li><li><kbd>Ctrl+J</kbd> Downloads</li>
          <li><kbd>Ctrl+F</kbd> Find in page</li><li><kbd>Ctrl+P</kbd> Print</li><li><kbd>Ctrl+Shift+Delete</kbd> Browsing data</li>
        </ul>}
      </div>
    </aside>
  );
}

function Downloads({ partition }: { partition: string }) {
  const listDownloads = window.stiyaBrowser?.listDownloads;
  const [downloads, setDownloads] = useState<BrowserDownload[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!listDownloads) return;
    let disposed = false;
    let timer: number;
    async function refresh() {
      try {
        const items = await listDownloads?.(partition);
        if (!disposed && items) { setDownloads(items); setFailed(false); }
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        if (!disposed) timer = window.setTimeout(() => void refresh(), 1000);
      }
    }
    void refresh();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [listDownloads, partition]);

  if (!listDownloads) return <p>Downloads are listed in the StiyaOS desktop app.</p>;
  if (failed) return <p role="status">Downloads couldn’t be loaded.</p>;
  if (!downloads.length) return <p>No downloads in this browser session.</p>;
  return (
    <ul className="stiya-browser__library-list">
      {downloads.map(item => (
        <li key={item.id}>
          <div className="stiya-browser__library-page">
            <span title={item.name}>{item.name}</span>
            <small>{item.state === 'progressing' ? 'Downloading' : item.state}</small>
            {item.state === 'progressing' && <progress max={item.total || undefined} value={item.total ? item.received : undefined} aria-label={item.name} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

function TabGroups({ group, groups, onGroup }: Pick<BrowserToolsProps, 'group' | 'groups' | 'onGroup'>) {
  const [name, setName] = useState(group);
  return (
    <div className="stiya-browser__tool-form">
      <form onSubmit={event => { event.preventDefault(); onGroup(name.trim()); }}>
        <label>Group for the current tab<input value={name} maxLength={24} onChange={event => setName(event.target.value)} /></label>
        <button type="submit" className="stiya-browser__library-action" disabled={!name.trim()}>Apply</button>
        {group && <button type="button" className="stiya-browser__library-action" onClick={() => onGroup('')}>Remove from group</button>}
      </form>
      {groups.length > 0 && <ul className="stiya-browser__library-list">{groups.map(entry => (
        <li key={entry.name}><button type="button" className="stiya-browser__library-page" onClick={() => onGroup(entry.name)}>{entry.name}<small>{entry.count} {entry.count === 1 ? 'tab' : 'tabs'}</small></button></li>
      ))}</ul>}
    </div>
  );
}

function BrowserSettings() {
  const engine = useBrowserLibrary(state => state.searchEngine);
  const setEngine = useBrowserLibrary(state => state.setSearchEngine);
  return (
    <div className="stiya-browser__tool-form">
      <label>Address bar search engine<select value={engine} onChange={event => setEngine(event.target.value as SearchEngine)}>
        {Object.keys(searchEngines).map(name => <option key={name}>{name}</option>)}
      </select></label>
    </div>
  );
}
