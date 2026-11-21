import { useEffect, useRef, useState } from 'react';
import {
  ArrowClockwiseIcon, ArrowLeftIcon, ArrowSquareOutIcon, BookmarkSimpleIcon, ClockCounterClockwiseIcon,
  GameControllerIcon, MagnifyingGlassIcon, PlayIcon, SquaresFourIcon,
} from '@phosphor-icons/react';
import { MediaHeader } from '../media/MediaUI';
import { loadCatalog, providerHome, signalGrid, type Game } from './gameCatalog';
import SignalGrid from './SignalGrid';
import './gameHub.css';

const views = [
  { id: 'browse', label: 'Browse', icon: SquaresFourIcon },
  { id: 'saved', label: 'Saved', icon: BookmarkSimpleIcon },
  { id: 'recent', label: 'Recently played', icon: ClockCounterClockwiseIcon },
] as const;
type View = typeof views[number]['id'];
type Library = { saved: string[]; recent: string[] };
const libraryKey = 'stiya-game-center-v1';

function readLibrary(): Library {
  try {
    const data = JSON.parse(localStorage.getItem(libraryKey) ?? '{}');
    const ids = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    return { saved: ids(data?.saved), recent: ids(data?.recent) };
  } catch { return { saved: [], recent: [] }; }
}

const previewTiles = [8, 13, 2, 16, 4, 11, 7, 14, 12, 1, 15, 5, 9, 6, 3, 10];

function GameArtwork({ game, eager = false }: { game: Game; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <div className="stiya-games__art" data-local={game.local === true} aria-hidden="true">
    {game.local ? <div className="stiya-games__preview-board">
      {previewTiles.map(tile => <span key={tile} data-highlight={tile === 1}>{tile}</span>)}
    </div> : game.image && !failed ? <img src={game.image} alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
      : <GameControllerIcon className="stiya-games__art-fallback" size={43} />}
  </div>;
}

function RemotePlayer({ game }: { game: Game }) {
  const embedded = Boolean(window.stiyaBrowser) || /\bElectron\//i.test(navigator.userAgent);
  const player = useRef<Electron.WebviewTag>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const guest = player.current;
    if (!guest) return;
    const ready = () => setStatus('ready');
    const failed = (event: Electron.DidFailLoadEvent) => {
      if (event.isMainFrame && event.errorCode !== -3) setStatus('error');
    };
    guest.addEventListener('did-finish-load', ready);
    guest.addEventListener('did-fail-load', failed);
    guest.setAttribute('src', game.url);
    return () => {
      guest.removeEventListener('did-finish-load', ready);
      guest.removeEventListener('did-fail-load', failed);
    };
  }, [game.url, retry]);

  const external = <a className="stiya-media__button stiya-media__primary" href={game.url} target="_blank" rel="noopener noreferrer">
    <ArrowSquareOutIcon size={17} aria-hidden /> Open game in browser
  </a>;

  return <div className="stiya-games__remote">
    {embedded && <webview key={retry} ref={player} className="stiya-games__webview" allowpopups={true}
      partition="stiya-private-gamehub" webpreferences="contextIsolation=yes,nodeIntegration=no,sandbox=yes" />}
    {!embedded || status !== 'ready' ? <div className="stiya-games__remote-overlay">
      <div className="stiya-media__empty">
        <GameControllerIcon size={32} aria-hidden />
        <h3>{!embedded ? 'Play ' + game.title : status === 'error' ? 'Game couldn’t load' : 'Loading game…'}</h3>
        <p>{!embedded ? 'This online game opens in a browser tab.' : status === 'error' ? 'Retry here or open the game in your browser.' : 'Connecting to Gamezop.'}</p>
        {embedded && status === 'error' && <button type="button" className="stiya-media__button"
          onClick={() => { setStatus('loading'); setRetry(value => value + 1); }}>Retry game</button>}
        {external}
      </div>
    </div> : null}
  </div>;
}

export default function GamesHubApp() {
  const [view, setView] = useState<View>('browse');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [remote, setRemote] = useState<Game[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [request, setRequest] = useState(0);
  const [library, setLibrary] = useState(readLibrary);
  const [playing, setPlaying] = useState<Game | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const playerTitle = useRef<HTMLHeadingElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    let active = true;
    void loadCatalog(controller.signal)
      .then(games => { if (active) { setRemote(games); setLoadState('loaded'); } })
      .catch(() => { if (active) setLoadState('error'); })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [request]);

  useEffect(() => {
    try { localStorage.setItem(libraryKey, JSON.stringify(library)); }
    catch { /* Favorites and recent games still work for this session. */ }
  }, [library]);

  useEffect(() => {
    if (playing) playerTitle.current?.focus();
    else previousFocus.current?.focus();
  }, [playing]);

  const games = [signalGrid, ...remote];
  const categories = [...new Set(games.flatMap(game => game.categories))].sort();
  const featured = remote.find(game => game.image && game.summary) ?? signalGrid;
  const indexed = new Map(games.map(game => [game.id, game]));
  const current = view === 'browse' ? games
    : (view === 'saved' ? library.saved : library.recent).flatMap(id => indexed.get(id) ?? []);
  const term = query.trim().toLowerCase();
  const filtered = current.filter(game => (!category || view !== 'browse' || game.categories.includes(category)) &&
    [game.title, ...game.categories].some(value => value.toLowerCase().includes(term)));
  const heading = view === 'saved' ? 'Saved games' : view === 'recent' ? 'Recently played' : 'All games';

  function selectView(next: View) {
    setView(next);
    setQuery('');
    setCategory('');
    scroll.current?.scrollTo(0, 0);
  }

  function save(game: Game) {
    setLibrary(old => ({ ...old, saved: old.saved.includes(game.id)
      ? old.saved.filter(id => id !== game.id) : [...old.saved, game.id] }));
  }

  function launch(game: Game, source: HTMLElement) {
    previousFocus.current = source;
    setPlaying(game);
    setLibrary(old => ({ ...old, recent: [game.id, ...old.recent.filter(id => id !== game.id)].slice(0, 25) }));
  }

  return <div className="stiya-media stiya-games" role="region" aria-label="Stiya Game Center">
    <div className="stiya-games__browser" hidden={Boolean(playing)}>
      <MediaHeader title="Game Center" icon={GameControllerIcon}>
        <nav className="stiya-media__nav" aria-label="Game Center views">
          {views.map(({ id, label, icon: Icon }) => <button type="button" key={id}
            aria-current={view === id ? 'page' : undefined} onClick={() => selectView(id)}><Icon size={17} aria-hidden /> {label}</button>)}
        </nav>
      </MediaHeader>
      <div className="stiya-media__toolbar">
        <div className="stiya-media__search">
          <MagnifyingGlassIcon size={17} aria-hidden />
          <input type="search" aria-label="Search games" placeholder="Search games" value={query}
            className="stiya-media__field" onChange={event => setQuery(event.target.value)} />
        </div>
        {view === 'browse' && <select className="stiya-media__field" aria-label="Game category" value={category}
          onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </select>}
      </div>
      <main ref={scroll} className="stiya-games__content stiya-media__content stiya-media__scroll">
        {view === 'browse' && !term && !category && <section className="stiya-games__feature" aria-label="Featured game">
          <div className="stiya-games__feature-copy">
            <p>{featured.local ? 'Offline game' : featured.categories[0] || 'Featured game'}</p>
            <h2>{featured.title}</h2>
            <p className="stiya-games__description">{featured.summary}</p>
            <button type="button" className="stiya-media__button" onClick={event => launch(featured, event.currentTarget)}>
              <PlayIcon size={16} weight="fill" aria-hidden /> Play {featured.title}
            </button>
          </div>
          <GameArtwork key={featured.id} game={featured} eager />
        </section>}

        {loadState === 'loading' && <p className="stiya-games__availability" role="status">Loading online games…</p>}
        {loadState === 'error' && <div className="stiya-games__availability">
          <span role="status">Online games are unavailable. You can still play Signal Grid.</span>
          <div className="stiya-media__group">
            <button type="button" className="stiya-media__button" onClick={() => { setLoadState('loading'); setRequest(value => value + 1); }}>
              <ArrowClockwiseIcon size={15} aria-hidden /> Retry
            </button>
            <a className="stiya-media__button" href={providerHome} target="_blank" rel="noopener noreferrer"><ArrowSquareOutIcon size={15} aria-hidden /> Open Gamezop</a>
          </div>
        </div>}

        <section aria-label={heading}>
          <div className="stiya-media__section-heading"><h2>{heading}</h2><p>{filtered.length} {filtered.length === 1 ? 'game' : 'games'}</p></div>
          {filtered.length ? <div className="stiya-games__grid">
            {filtered.map(game => <article className="stiya-games__card stiya-media__card" key={game.id}>
              <GameArtwork game={game} />
              <div className="stiya-games__card-details">
                <div><h3 title={game.title}>{game.title}</h3><p>{game.categories[0] || 'Online'}{game.local && ' · Offline'}</p></div>
                <button type="button" className="stiya-media__icon" aria-pressed={library.saved.includes(game.id)}
                  aria-label={'Save ' + game.title} title={library.saved.includes(game.id) ? 'Remove from saved games' : 'Save game'} onClick={() => save(game)}>
                  <BookmarkSimpleIcon size={18} weight={library.saved.includes(game.id) ? 'fill' : 'regular'} aria-hidden />
                </button>
                <button type="button" className="stiya-media__button stiya-media__primary" aria-label={'Launch ' + game.title}
                  onClick={event => launch(game, event.currentTarget)}><PlayIcon size={15} weight="fill" aria-hidden /> Play</button>
              </div>
            </article>)}
          </div> : <div className="stiya-media__empty stiya-media__card">
            <GameControllerIcon size={30} aria-hidden />
            <h3>{term ? 'No matching games' : view === 'saved' ? 'No saved games available' : view === 'recent' ? 'No recently played games available' : 'No games in this category'}</h3>
            <p>{term ? 'Try another title or category.' : view === 'saved' ? 'Use the bookmark on a game to keep it here.' : 'Browse games to find something to play.'}</p>
            {!term && view !== 'browse' && <button type="button" className="stiya-media__button" onClick={() => selectView('browse')}>Browse games</button>}
          </div>}
        </section>
      </main>
    </div>

    {playing && <div className="stiya-games__play">
      <header className="stiya-games__play-header">
        <button type="button" className="stiya-media__button" onClick={() => setPlaying(null)}><ArrowLeftIcon size={17} aria-hidden /> Back to hub</button>
        <h2 ref={playerTitle} tabIndex={-1}>{playing.title}</h2>
        {!playing.local && <a className="stiya-media__icon" href={playing.url} target="_blank" rel="noopener noreferrer" aria-label="Open in browser"><ArrowSquareOutIcon size={19} aria-hidden /></a>}
      </header>
      {playing.local ? <SignalGrid /> : <RemotePlayer game={playing} />}
    </div>}
  </div>;
}
