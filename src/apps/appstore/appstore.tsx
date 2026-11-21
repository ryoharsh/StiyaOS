import { AppIcon } from '../../components/AppIcon';
import { isValidElement, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRightIcon, BookmarkSimpleIcon, BrowsersIcon, CheckCircleIcon, MagnifyingGlassIcon, StorefrontIcon, XIcon,
} from '@phosphor-icons/react';
import { useAppManager } from '../../context/useAppManager';
import { MediaHeader, MediaToast } from '../media/MediaUI';
import { useInstalledApps, protectedApps, normalizeAppUrl } from '../../store/useInstalledApps';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { useRecentApps } from '../../store/useRecentApps';
import { categories, listings } from './catalog';
import './appstore.css';
import { readAppIcon, websiteAppIcon } from '../../utils/appIcons';

const savedKey = 'stiya.appstore.saved';
const views = ['Explore', 'Installed', 'Saved'] as const;
const filters = ['All apps', ...categories] as const;

function readSaved(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(savedKey) ?? '[]');
    return Array.isArray(data) ? data.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export default function AppStore() {
  const { allApps, availableApps, openApp, windowManager, defaultPinnedApps } = useAppManager();
  const { customApps, install, uninstall, addCustom, setIcon } = useInstalledApps();
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customIcon, setCustomIcon] = useState<string | undefined>();
  const [iconWorking, setIconWorking] = useState(false);
  const [view, setView] = useState<typeof views[number]>('Explore');
  const [category, setCategory] = useState<typeof filters[number]>('All apps');
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(readSaved);
  const searchRef = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

  const catalog = Object.values(availableApps).flatMap(app => {
    if (!isValidElement(app.component) || typeof app.icon !== 'string') return [];
    const custom = customApps.find(item => item.id === app.id);
    const listing = listings[app.id] ?? { category: 'Utilities', description: custom ? new URL(custom.url).hostname : 'Manage apps in StiyaOS.', kind: custom ? 'Web app' as const : undefined };
    return [{ id: app.id, name: app.name, icon: app.icon, ...listing }];
  }).sort((a, b) => a.name.localeCompare(b.name));

  const results = catalog.filter(app => {
    if (view === 'Installed' && !Object.hasOwn(allApps, app.id)) return false;
    if (view === 'Saved' && !saved.includes(app.id)) return false;
    if (category !== 'All apps' && app.category !== category) return false;
    const searchable = [app.name, app.id, app.description, app.category, app.kind].join(' ').toLowerCase();
    return terms.every(term => searchable.includes(term));
  });

  const featured = view === 'Explore' && category === 'All apps' && terms.length === 0
    ? catalog.find(app => app.id === 'notepad' && Object.hasOwn(allApps, app.id))
    : undefined;

  useEffect(() => {
    try {
      localStorage.setItem(savedKey, JSON.stringify(saved));
    } catch {
      // The existing selection remains available in the current window.
    }
  }, [saved]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function manageApp(id: string, remove = false) {
    try {
      if (remove) {
        uninstall(id);
        windowManager.windows.filter(app => app.appId === id).forEach(app => windowManager.closeWindow(app.instanceId));
        const settings = useStiyaSettings.getState();
        settings.update('pinnedApps', (settings.preferences.pinnedApps ?? defaultPinnedApps).filter(item => item !== id));
        settings.update('startPinnedApps', (settings.preferences.startPinnedApps ?? Object.keys(allApps).slice(0, 18)).filter(item => item !== id));
        useRecentApps.getState().remove(id);
      } else install(id);
      setNotice({ type: 'success', message: availableApps[id].name + (remove ? ' uninstalled. Your files and website account are kept.' : ' installed.') });
    } catch (error) {
      setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Could not save the app change.' });
    }
  }

  function installWebsite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (iconWorking) return;
    try {
      const url = normalizeAppUrl(customUrl);
      const existing = Object.values(availableApps).find(app => {
        if (!isValidElement<{ url?: string }>(app.component) || !app.component.props.url) return false;
        return normalizeAppUrl(app.component.props.url) === url;
      });
      if (existing) {
        if (customIcon && customApps.some(app => app.id === existing.id)) setIcon(existing.id, customIcon);
        install(existing.id);
      } else addCustom(customName, url, customIcon);
      setCustomName('');
      setCustomUrl('');
      setCustomIcon(undefined);
      setNotice({ type: 'success', message: (existing?.name || customName.trim()) + ' installed. Find it in Start or Installed apps.' });
    } catch (error) {
      setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Could not install this web app.' });
    }
  }

  function resetFilters() {
    setCategory('All apps');
    setQuery('');
  }

  function changeView(nextView: typeof views[number]) {
    setView(nextView);
    resetFilters();
  }

  function toggleSaved(id: string) {
    setSaved(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  }

  return (
    <div className="stiya-media stiya-store" role="region" aria-label="Stiya App Store">
      <MediaHeader title="App Store" icon={StorefrontIcon}>
        <div className="store-header-controls">
          <nav className="stiya-media__nav store-nav" aria-label="Store views">
            {views.map(item => (
              <button key={item} type="button" aria-current={view === item ? 'page' : undefined} onClick={() => {
                if (item !== view) changeView(item);
              }}>
                {item === 'Explore' ? <BrowsersIcon size={17} aria-hidden /> : <BookmarkSimpleIcon size={17} aria-hidden />}
                {item}
              </button>
            ))}
          </nav>
          <div className="store-search" role="search">
            <MagnifyingGlassIcon size={17} aria-hidden />
            <input ref={searchRef} type="search" className="stiya-media__field" aria-label="Search apps" placeholder="Search apps" value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Escape' && query) {
                  event.stopPropagation();
                  setQuery('');
                }
              }} />
            {query && <button type="button" className="stiya-media__icon" aria-label="Clear search" onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}><XIcon size={15} aria-hidden /></button>}
          </div>
        </div>
      </MediaHeader>

      <main className="store-workspace stiya-media__scroll">
        <div className="store-content">
          <details className="stiya-media__card store-installer">
            <summary>Install a web app</summary>
            <form onSubmit={installWebsite} className="store-install-form">
              <p>Add a website to StiyaOS as an app. Website sign-in and offline support depend on the provider.</p>
              <label>App name<input className="stiya-media__field" required maxLength={60} value={customName} onChange={event => setCustomName(event.target.value)} placeholder="My app" /></label>
              <label>Website address<input className="stiya-media__field" type="url" required maxLength={2048} pattern="https://.*" value={customUrl} onChange={event => setCustomUrl(event.target.value)} placeholder="https://example.com" /></label>
              <div className="store-install-icon">
                <AppIcon src={customIcon || websiteAppIcon(customUrl)} alt="App icon preview" width={48} height={48} />
                <label>App icon<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={iconWorking} onChange={async event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (!file) return;
                  setIconWorking(true);
                  try { setCustomIcon(await readAppIcon(file)); }
                  catch (error) { setNotice({ type: 'error', message: error instanceof Error ? error.message : 'Could not load this icon.' }); }
                  finally { setIconWorking(false); }
                }} /><small>Uses the website icon automatically, or choose an image under 2 MB.</small></label>
                {customIcon && <button type="button" className="stiya-media__button" onClick={() => setCustomIcon(undefined)}>Use website icon</button>}
              </div>
              <button type="submit" disabled={iconWorking} className="stiya-media__button stiya-media__primary">{iconWorking ? 'Preparing icon…' : 'Install app'}</button>
            </form>
          </details>
          {featured && <section className="store-feature" aria-labelledby="store-feature-title">
            <div className="store-feature-copy">
              <p>Featured on Stiya</p>
              <h2 id="store-feature-title">{featured.name}</h2>
              <p>{featured.description}</p>
              <button type="button" className="stiya-media__button stiya-media__primary" aria-label={'Open featured ' + featured.name} onClick={() => openApp(featured.id)}>
                Open {featured.name}<ArrowUpRightIcon size={15} aria-hidden />
              </button>
            </div>
            <div className="store-feature-art" aria-hidden><AppIcon src={featured.icon} alt="" draggable={false} /></div>
          </section>}

          <section aria-labelledby="store-catalog-title">
            <div className="store-section-heading">
              <h2 id="store-catalog-title">{view === 'Explore' ? 'Browse apps' : view === 'Installed' ? 'Installed apps' : 'Saved apps'}</h2>
              <span role="status">{results.length} {results.length === 1 ? 'app' : 'apps'}</span>
            </div>

            <div className="store-filters" role="group" aria-label="App categories">
              {filters.map(filter => (
                <button key={filter} type="button" className="stiya-media__button" aria-pressed={category === filter} onClick={() => setCategory(filter)}>{filter}</button>
              ))}
            </div>

            {results.length ? <ul className="store-grid">
              {results.map(app => {
                const isSaved = saved.includes(app.id);
                const installed = Object.hasOwn(allApps, app.id);
                return <li key={app.id} className="stiya-media__card store-card">
                  <div className="store-card-header">
                    <AppIcon src={app.icon} alt="" draggable={false} loading="lazy" />
                    <div><h3>{app.name}</h3><span>{app.category}</span></div>
                    <button type="button" className="stiya-media__icon store-bookmark" aria-label={'Save ' + app.name} aria-pressed={isSaved}
                      title={isSaved ? 'Remove from saved apps' : 'Save app'} onClick={() => toggleSaved(app.id)}>
                      <BookmarkSimpleIcon size={18} weight={isSaved ? 'fill' : 'regular'} aria-hidden />
                    </button>
                  </div>
                  <p>{app.description}</p>
                  <div className="store-card-footer">
                    <span>{app.kind ? <BrowsersIcon size={14} aria-hidden /> : <CheckCircleIcon size={14} aria-hidden />}
                      {installed ? (protectedApps.has(app.id) ? 'System app' : 'Installed') : app.kind ?? 'Built in'}</span>
                    <div className="store-app-actions">
                      {installed && !protectedApps.has(app.id) && <button type="button" className="stiya-media__button" aria-label={'Uninstall ' + app.name} onClick={() => manageApp(app.id, true)}>Uninstall</button>}
                      <button type="button" className="stiya-media__button" aria-label={(installed ? 'Open ' : 'Install ') + app.name} onClick={() => installed ? openApp(app.id) : manageApp(app.id)}>
                        {installed ? 'Open' : 'Install'}<ArrowUpRightIcon size={13} aria-hidden />
                      </button>
                    </div>
                  </div>
                </li>;
              })}
            </ul> : <div className="stiya-media__empty store-empty">
              {view === 'Saved' && !terms.length && category === 'All apps' ? <>
                <BookmarkSimpleIcon size={27} aria-hidden /><h3>No saved apps yet</h3>
                <p>Use the bookmark button on an app to save it here.</p>
                <button type="button" className="stiya-media__button" onClick={() => changeView('Explore')}>Explore apps</button>
              </> : <>
                <MagnifyingGlassIcon size={27} aria-hidden /><h3>No matching apps</h3>
                <p>Try another search or category.</p>
                <button type="button" className="stiya-media__button" onClick={resetFilters}>Clear filters</button>
              </>}
            </div>}
          </section>
        </div>
      </main>
      {notice && <MediaToast notice={notice} dismiss={() => setNotice(null)} />}
    </div>
  );
}
