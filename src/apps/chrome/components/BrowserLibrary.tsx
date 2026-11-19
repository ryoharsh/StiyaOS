import { useEffect, useRef, useState } from 'react';
import { BookmarkSimpleIcon, ClockCounterClockwiseIcon, CookieIcon, MagnifyingGlassIcon, PencilSimpleIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { useBrowserLibrary, type ClearSiteData, type CookieSite, type LibraryView, type SavedPage } from '../browserLibrary';
import { displayHost } from '../browserState';

const sections = [
  { id: 'bookmarks', name: 'Bookmarks', Icon: BookmarkSimpleIcon },
  { id: 'history', name: 'History', Icon: ClockCounterClockwiseIcon },
  { id: 'siteData', name: 'Site data', Icon: CookieIcon },
] as const;

const visitDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface BrowserLibraryProps {
  view: LibraryView;
  origin: string | null;
  privateMode: boolean;
  onSelect: (view: LibraryView) => void;
  onClose: () => void;
  onOpen: (page: SavedPage) => void;
}

export default function BrowserLibrary({ view, origin, onSelect, onClose, onOpen, privateMode }: BrowserLibraryProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const name = sections.find(section => section.id === view)?.name;

  useEffect(() => { closeButton.current?.focus(); }, []);

  return (
    <aside className="stiya-browser__library" aria-label="Browser library">
      <div className="stiya-browser__library-top">
        <nav aria-label="Library sections">
          {sections.filter(section => !privateMode || section.id !== 'siteData').map(({ id, name, Icon }) => (
            <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => onSelect(id)}>
              <Icon size={16} aria-hidden /> {name}
            </button>
          ))}
        </nav>
        <button ref={closeButton} type="button" className="stiya-browser__library-icon" aria-label="Close browser library" onClick={onClose}>
          <XIcon size={17} aria-hidden />
        </button>
      </div>
      <div className="stiya-browser__library-body">
        <h2>{name}</h2>
        {view === 'siteData' ? <SiteData origin={origin} /> : <PageList key={view} view={view} onOpen={onOpen} />}
      </div>
    </aside>
  );
}

function FilterInput({ name, value, onChange }: { name: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="stiya-browser__library-filter">
      <MagnifyingGlassIcon size={16} aria-hidden />
      <input aria-label={name} placeholder={name} value={value} onChange={event => onChange(event.target.value)} />
    </label>
  );
}

function PageList({ view, onOpen }: { view: 'bookmarks' | 'history'; onOpen: (page: SavedPage) => void }) {
  const bookmarks = useBrowserLibrary(state => state.bookmarks);
  const visits = useBrowserLibrary(state => state.visits);
  const removeBookmark = useBrowserLibrary(state => state.removeBookmark);
  const renameBookmark = useBrowserLibrary(state => state.renameBookmark);
  const removeVisit = useBrowserLibrary(state => state.removeVisit);
  const clearHistory = useBrowserLibrary(state => state.clearHistory);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<SavedPage | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const matches = (page: SavedPage) => (page.title + ' ' + page.url).toLowerCase().includes(query.trim().toLowerCase());
  const isHistory = view === 'history';
  const rows = isHistory
    ? visits.map(visit => ({ key: visit.id, page: visit, time: visit.visitedAt }))
    : bookmarks.map(page => ({ key: page.url, page, time: null }));
  const filtered = rows.filter(({ page }) => matches(page));

  return (
    <>
      <div className="stiya-browser__library-tools">
        <FilterInput name={isHistory ? 'Search history' : 'Search bookmarks'} value={query} onChange={setQuery} />
        {isHistory && visits.length > 0 && (
          <button type="button" className="stiya-browser__library-action" onClick={() => setConfirmClear(true)}>Clear history</button>
        )}
      </div>
      {confirmClear && (
        <Confirmation
          message="Clear all Stiya browsing history?"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => { clearHistory(); setConfirmClear(false); }}
        />
      )}
      {filtered.length === 0 ? (
        <p className="stiya-browser__library-empty">
          {rows.length ? 'No matching pages.' : isHistory ? 'Pages you open from Stiya Browser will appear here.' : 'Use the star in the address bar to save a page.'}
        </p>
      ) : (
        <ul className="stiya-browser__library-list">
          {filtered.map(({ key, page, time }) => (
            <li key={key}>
              {editing?.url === page.url ? (
                <form className="stiya-browser__library-edit" onSubmit={event => {
                  event.preventDefault();
                  renameBookmark(page.url, editing.title);
                  setEditing(null);
                }}>
                  <input aria-label="Bookmark name" autoFocus value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} />
                  <button className="stiya-browser__library-action" type="submit">Save</button>
                  <button className="stiya-browser__library-action" type="button" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <button className="stiya-browser__library-page" type="button" title={page.url} onClick={() => onOpen(page)}>
                    <span>{page.title}</span><small>{displayHost(page.url)}{time !== null ? ' · ' + visitDate.format(time) : ''}</small>
                  </button>
                  {!isHistory && (
                    <button className="stiya-browser__library-icon" type="button" title="Rename bookmark" aria-label={'Rename ' + page.title} onClick={() => setEditing(page)}>
                      <PencilSimpleIcon size={16} aria-hidden />
                    </button>
                  )}
                  <button
                    className="stiya-browser__library-icon"
                    type="button"
                    title={isHistory ? 'Remove visit' : 'Remove bookmark'}
                    aria-label={'Remove ' + page.title}
                    onClick={() => isHistory ? removeVisit(key) : removeBookmark(page.url)}
                  >
                    <TrashIcon size={16} aria-hidden />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Confirmation({ message, onConfirm, onCancel, busy = false }: {
  message: string; onConfirm: () => void; onCancel: () => void; busy?: boolean;
}) {
  return (
    <div className="stiya-browser__library-confirm">
      <p>{message}</p>
      <button type="button" className="stiya-browser__library-action" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="button" className="stiya-browser__library-action" data-danger onClick={onConfirm} disabled={busy}>{busy ? 'Clearing…' : 'Clear'}</button>
    </div>
  );
}

function SiteData({ origin }: { origin: string | null }) {
  const api = window.stiyaBrowser;
  const available = Boolean(api?.listCookieSites && api?.clearSiteData);
  const [sites, setSites] = useState<CookieSite[] | null>(null);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<ClearSiteData | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [listError, setListError] = useState(false);

  useEffect(() => {
    if (!api?.listCookieSites) return;
    let active = true;
    void api.listCookieSites()
      .then(result => { if (active) setSites(result); })
      .catch(() => { if (active) setListError(true); });
    return () => { active = false; };
  }, [api]);

  async function confirm() {
    if (!pending || !api?.clearSiteData || !api.listCookieSites || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await api.clearSiteData(pending);
      setPending(null);
      setMessage(pending.kind === 'cache' ? 'Cached files cleared.' : 'Site data cleared.');
      try {
        setSites(await api.listCookieSites());
        setListError(false);
      } catch {
        setListError(true);
      }
    } catch {
      setMessage('Could not clear browser data.');
    } finally {
      setBusy(false);
    }
  }

  if (!available) return <p className="stiya-browser__library-empty">Cookie and cache controls are available in the StiyaOS desktop app.</p>;
  const filtered = sites?.filter(site => site.domain.includes(query.trim().toLowerCase())) ?? [];
  const confirmation = pending?.kind === 'site'
    ? 'Clear data for ' + displayHost(pending.origin) + '? Related domains may share cookies, and you may be signed out.'
    : pending?.kind === 'allSites'
      ? 'Clear cookies and storage for every site? This can sign you out of websites.'
      : 'Clear cached files for all sites?';

  return (
    <>
      <div className="stiya-browser__library-tools">
        {origin && <button type="button" className="stiya-browser__library-action" disabled={busy} onClick={() => setPending({ kind: 'site', origin })}>Clear current site</button>}
        <button type="button" className="stiya-browser__library-action" disabled={busy} onClick={() => setPending({ kind: 'allSites' })}>Clear all site data</button>
        <button type="button" className="stiya-browser__library-action" disabled={busy} onClick={() => setPending({ kind: 'cache' })}>Clear cache</button>
      </div>
      {pending && <Confirmation message={confirmation} onCancel={() => setPending(null)} onConfirm={() => void confirm()} busy={busy} />}
      {message && <p className="stiya-browser__library-status" role="status">{message}</p>}
      <FilterInput name="Find cookie domains" value={query} onChange={setQuery} />
      {listError || !sites || filtered.length === 0 ? (
        <p className="stiya-browser__library-empty">
          {listError ? 'Could not load cookies.' : !sites ? 'Loading cookies…' : sites.length ? 'No matching domains.' : 'No stored cookies.'}
        </p>
      ) : (
        <ul className="stiya-browser__library-list">
          {filtered.map(site => (
            <li className="stiya-browser__cookie-row" key={site.domain}>
              <span>{site.domain}</span><small>{site.count} {site.count === 1 ? 'cookie' : 'cookies'}</small>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
