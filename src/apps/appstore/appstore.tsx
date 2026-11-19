import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRightIcon, BookmarkSimpleIcon, BrowsersIcon, CheckCircleIcon, MagnifyingGlassIcon, StorefrontIcon, XIcon,
} from '@phosphor-icons/react';
import { useAppManager } from '../../context/useAppManager';
import { MediaHeader } from '../media/MediaUI';
import { categories, listings } from './catalog';
import './appstore.css';

const savedKey = 'stiya.appstore.saved';
const views = ['Explore', 'Saved'] as const;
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
  const { allApps, openApp } = useAppManager();
  const [view, setView] = useState<typeof views[number]>('Explore');
  const [category, setCategory] = useState<typeof filters[number]>('All apps');
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(readSaved);
  const searchRef = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

  const catalog = Object.entries(listings).flatMap(([id, listing]) => {
    const app = allApps[id];
    return app && typeof app.icon === 'string' ? [{ id, name: app.name, icon: app.icon, ...listing }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name));

  const results = catalog.filter(app => {
    if (view === 'Saved' && !saved.includes(app.id)) return false;
    if (category !== 'All apps' && app.category !== category) return false;
    const searchable = [app.name, app.id, app.description, app.category, app.kind].join(' ').toLowerCase();
    return terms.every(term => searchable.includes(term));
  });

  const featured = view === 'Explore' && category === 'All apps' && terms.length === 0
    ? catalog.find(app => app.id === 'notepad')
    : undefined;

  useEffect(() => {
    try {
      localStorage.setItem(savedKey, JSON.stringify(saved));
    } catch {
      // The existing selection remains available in the current window.
    }
  }, [saved]);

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
          {featured && <section className="store-feature" aria-labelledby="store-feature-title">
            <div className="store-feature-copy">
              <p>Featured on Stiya</p>
              <h2 id="store-feature-title">{featured.name}</h2>
              <p>{featured.description}</p>
              <button type="button" className="stiya-media__button stiya-media__primary" aria-label={'Open featured ' + featured.name} onClick={() => openApp(featured.id)}>
                Open {featured.name}<ArrowUpRightIcon size={15} aria-hidden />
              </button>
            </div>
            <div className="store-feature-art" aria-hidden><img src={featured.icon} alt="" draggable={false} /></div>
          </section>}

          <section aria-labelledby="store-catalog-title">
            <div className="store-section-heading">
              <h2 id="store-catalog-title">{view === 'Explore' ? 'Browse apps' : 'Saved apps'}</h2>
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
                return <li key={app.id} className="stiya-media__card store-card">
                  <div className="store-card-header">
                    <img src={app.icon} alt="" draggable={false} loading="lazy" />
                    <div><h3>{app.name}</h3><span>{app.category}</span></div>
                    <button type="button" className="stiya-media__icon store-bookmark" aria-label={'Save ' + app.name} aria-pressed={isSaved}
                      title={isSaved ? 'Remove from saved apps' : 'Save app'} onClick={() => toggleSaved(app.id)}>
                      <BookmarkSimpleIcon size={18} weight={isSaved ? 'fill' : 'regular'} aria-hidden />
                    </button>
                  </div>
                  <p>{app.description}</p>
                  <div className="store-card-footer">
                    <span>{app.kind ? <BrowsersIcon size={14} aria-hidden /> : <CheckCircleIcon size={14} aria-hidden />}
                      {app.kind ?? 'Built in'}</span>
                    <button type="button" className="stiya-media__button" aria-label={'Open ' + app.name} onClick={() => openApp(app.id)}>
                      Open<ArrowUpRightIcon size={13} aria-hidden />
                    </button>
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
    </div>
  );
}
