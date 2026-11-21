import { useCallback, useContext, useEffect, useEffectEvent, useId, useReducer, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowClockwiseIcon, ArrowLeftIcon, ArrowRightIcon, ArrowSquareOutIcon, ShieldCheckIcon,
  GlobeIcon, HouseIcon, MagnifyingGlassIcon, PlusIcon, StarIcon, DotsThreeVerticalIcon, WarningCircleIcon, XIcon,
} from '@phosphor-icons/react';
import BrowserGuest, { type GuestHandle } from './BrowserGuest';
import ChromeTab from './components/ChromeTab';
import { BrowserMenu, BrowserTools, type BrowserPanel, type MenuAction } from './components/BrowserMenu';
import { WindowChromeContext } from '../../components/window/windowChrome';
import { useAppManager } from '../../context/useAppManager';
import { useSetupStore } from '../../store/useSetupStore';
import stiyaMark from '../../assets/logo_grad.png';
import gitHubIcon from '../../assets/appIcons/github.png';
import youTubeIcon from '../../assets/appIcons/youtube.png';
import docsIcon from '../../assets/appIcons/docs.png';
import wikipediaIcon from '../../assets/appIcons/wikipedia.ico';
import BrowserLibrary from './components/BrowserLibrary';
import { savedAddress, useBrowserLibrary, type BrowserCommand, type LibraryView } from './browserLibrary';
import { BROWSER_PARTITION, browserReducer, createTab, displayHost, HOME_URL, initialBrowserState, resolveAddress, websiteUrl } from './browserState';
import './browser.css';
import { useBrowserLinks } from '../../store/useBrowserLinks';

const shortcuts = [
  { label: 'Wikipedia', url: 'https://www.wikipedia.org/', icon: wikipediaIcon },
  { label: 'GitHub', url: 'https://github.com/', icon: gitHubIcon },
  { label: 'YouTube', url: 'https://www.youtube.com/', icon: youTubeIcon },
  { label: 'Google Docs', url: 'https://docs.google.com/', icon: docsIcon },
];

function shortcutCommand(event: KeyboardEvent): BrowserCommand | undefined {
  if (event.nativeEvent.isComposing) return;
  if (event.ctrlKey || event.metaKey) {
    if (event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'tab' || key === 'pageup' || key === 'pagedown') {
      return event.shiftKey || key === 'pageup' ? 'previous' : 'next';
    }
    if (key === 't') return event.shiftKey ? 'reopen' : 'new';
    if (event.shiftKey && key === 'delete') return 'siteData';
    if (event.shiftKey && key === 'o') return 'bookmarks';
    if (key === 'n') return event.shiftKey ? 'privateWindow' : 'window';
    if (key === '+' || key === '=') return 'zoomIn';
    if (event.shiftKey) return;
    if (key === 'j') return 'downloads';
    if (key === 'f') return 'find';
    if (key === 'p') return 'print';
    if (key === '-') return 'zoomOut';
    if (key === '0') return 'zoomReset';
    if (key === 'd') return 'bookmark';
    if (key === 'h') return 'history';
    if (key === 'w') return 'close';
    if (key === 'l') return 'address';
    if (key === 'r') return 'reload';
  }
  if (event.altKey && event.key === 'ArrowLeft') return 'back';
  if (event.altKey && event.key === 'ArrowRight') return 'forward';
  if (event.key === 'F5') return 'reload';
}

export default function ChromeBrowser({ privatePartition }: { privatePartition?: string }) {
  const privateMode = Boolean(privatePartition);
  const root = useRef<HTMLElement>(null);
  const privateCleanup = useRef<number | undefined>(undefined);
  const windowChrome = useContext(WindowChromeContext);
  const pendingLinks = useBrowserLinks(state => state.pending);
  const { allApps, openApp, windowManager, openAssistant } = useAppManager();
  const profile = useSetupStore(state => state.wizardData.auth);
  const prefix = useId();
  const partition = privatePartition ?? BROWSER_PARTITION;
  const [state, dispatch] = useReducer(browserReducer, undefined, initialBrowserState);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [library, setLibrary] = useState<LibraryView | BrowserPanel | 'menu' | null>(null);
  const [finding, setFinding] = useState(false);
  const [findText, setFindText] = useState('');
  const [notice, setNotice] = useState('');
  const findInput = useRef<HTMLInputElement>(null);
  const searchEngine = useBrowserLibrary(state => state.searchEngine);
  const toggleBookmark = useBrowserLibrary(state => state.toggleBookmark);
  const libraryButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  const menuOpen = library === 'menu';
  const address = useRef<HTMLInputElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const guests = useRef(new Map<string, GuestHandle>());
  const nextId = useRef(0);
  const embedded = /\bElectron\//i.test(navigator.userAgent) || Boolean(window.stiyaBrowser);
  const active = state.tabs.find(tab => tab.id === state.activeId)!;
  const shownUrl = active.pendingUrl ?? active.url;
  const isHome = shownUrl === HOME_URL && !active.error;
  const addressValue = addressDraft ?? (shownUrl === HOME_URL ? '' : shownUrl);
  const site = websiteUrl(shownUrl);
  const currentPage = active.error || active.pendingUrl ? null : savedAddress(active.url);
  const pageReady = embedded && !!active.initialUrl && !active.loading && !isHome && !active.error;
  const groups = new Map<string, number>();
  for (const tab of state.tabs) if (tab.group) groups.set(tab.group, (groups.get(tab.group) ?? 0) + 1);
  const bookmarked = useBrowserLibrary(state => state.bookmarks.some(page => page.url === currentPage));

  function bookmarkPage() {
    if (currentPage) toggleBookmark(currentPage, active.title);
  }

  function closeLibrary() {
    setLibrary(null);
    libraryButton.current?.focus();
  }

  const register = useCallback((id: string, guest: GuestHandle | null) => {
    if (guest) guests.current.set(id, guest);
    else guests.current.delete(id);
  }, []);

  const selectTab = useCallback((id: string) => {
    setAddressDraft(null);
    setSearch('');
    setFinding(false);
    setFindText('');
    dispatch({ type: 'select', id });
  }, []);

  const closeTab = useCallback((id: string) => {
    dispatch({ type: 'close', id, replacement: createTab('tab-' + ++nextId.current) });
    setAddressDraft(null);
    setSearch('');
  }, []);

  function openTab(url = HOME_URL) {
    dispatch({ type: 'open', tab: createTab('tab-' + ++nextId.current, url, embedded) });
    setAddressDraft(null);
    setSearch('');
    setLibrary(null);
    if (url === HOME_URL) address.current?.focus();
  }

  function closeFind() {
    const guest = guests.current.get(active.id);
    if (guest?.ready) guest.view.stopFindInPage('clearSelection');
    setFinding(false);
    setFindText('');
  }

  function navigate(url: string) {
    if (url === HOME_URL ? isHome : !websiteUrl(url)) return;
    dispatch({ type: 'navigate', id: active.id, url, embedded });
    setAddressDraft(null);
    setSearch('');
    const guest = guests.current.get(active.id);
    if (guest?.ready) {
      void guest.view.loadURL(url).catch(() => {
        // Main-frame failures and cancellation are handled by the guest's navigation events.
      });
    } else if (guest) {
      guest.view.setAttribute('src', url);
    }
  }

  const receiveLinks = useEffectEvent(() => {
    if (!windowChrome) return;
    const links = useBrowserLinks.getState().take(windowChrome.instanceId);
    links.forEach((link, index) => {
      if (index === 0 && isHome && state.tabs.length === 1) navigate(link.url);
      else openTab(link.url);
    });
  });
  useEffect(() => {
    if (windowChrome && pendingLinks.some(link => link.windowId === windowChrome.instanceId)) receiveLinks();
  }, [pendingLinks, windowChrome]);

  function submit(event: FormEvent, input: string) {
    event.preventDefault();
    const url = resolveAddress(input, searchEngine);
    if (!url) return;
    navigate(url);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function history(direction: 'back' | 'forward') {
    const guest = guests.current.get(active.id);
    if (!guest?.ready) return;
    if (direction === 'back' && guest.view.canGoBack()) guest.view.goBack();
    if (direction === 'forward' && guest.view.canGoForward()) guest.view.goForward();
  }

  function reload() {
    if (isHome || !embedded) return;
    if (active.error) {
      navigate(shownUrl);
      return;
    }
    const guest = guests.current.get(active.id);
    if (guest?.ready) guest.view.reload();
  }

  function tabKeyDown(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const index = state.tabs.findIndex(tab => tab.id === id);
    let target: number;
    if (event.key === 'ArrowLeft') target = (index + state.tabs.length - 1) % state.tabs.length;
    else if (event.key === 'ArrowRight') target = (index + 1) % state.tabs.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = state.tabs.length - 1;
    else if (event.key === 'Delete') {
      event.preventDefault();
      closeTab(id);
      requestAnimationFrame(() => strip.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
      return;
    } else return;

    event.preventDefault();
    selectTab(state.tabs[target].id);
    strip.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  }

  function runCommand(command: MenuAction) {
    if (command !== 'zoomIn' && command !== 'zoomOut' && command !== 'zoomReset') setLibrary(null);
    switch (command) {
      case 'new': openTab(); break;
      case 'window': openApp('chrome'); break;
      case 'privateWindow': {
        const id = crypto.randomUUID?.().replaceAll('-', '') ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
        windowManager.openWindow({ ...allApps.chrome, name: 'Private Browser', component: <ChromeBrowser privatePartition={'stiya-private-' + id} /> });
        break;
      }
      case 'exit': windowChrome?.close(); break;
      case 'fullscreen': {
        if (!root.current) break;
        const operation = document.fullscreenElement === root.current ? document.exitFullscreen() : root.current.requestFullscreen();
        void operation.catch(() => setNotice('Could not change full screen mode.'));
        break;
      }
      case 'profile': openApp('settings'); break;
      case 'assistant': openAssistant(); break;
      case 'downloads':
      case 'groups':
      case 'settings':
      case 'help': setLibrary(command); break;
      case 'find': if (pageReady) { setFinding(true); requestAnimationFrame(() => findInput.current?.focus()); } break;
      case 'translate': {
        const url = savedAddress(active.url);
        if (url && !privateMode) {
          const language = navigator.language.split('-')[0];
          openTab('https://translate.google.com/translate?sl=auto&tl=' + encodeURIComponent(language) + '&u=' + encodeURIComponent(url));
        }
        break;
      }
      case 'share': {
        const url = savedAddress(active.url);
        if (url) void navigator.clipboard.writeText(url).then(() => setNotice('Page link copied.')).catch(() => setNotice('Could not copy the page link.'));
        break;
      }
      case 'print': {
        const guest = guests.current.get(active.id);
        if (pageReady && guest?.ready) void guest.view.print().catch(() => setNotice('Could not print this page.'));
        break;
      }
      case 'savePdf': {
        const guest = guests.current.get(active.id);
        if (pageReady && guest?.ready) void window.stiyaBrowser?.savePagePdf?.(guest.view.getWebContentsId())
          .then(saved => { if (saved) setNotice('PDF saved.'); }).catch(() => setNotice('Could not save the PDF.'));
        break;
      }
      case 'zoomIn':
      case 'zoomOut':
      case 'zoomReset': {
        const guest = guests.current.get(active.id);
        if (!pageReady || !guest?.ready) break;
        const current = guest.view.getZoomFactor();
        const zoom = command === 'zoomReset' ? 1 : Math.max(.5, Math.min(2, Math.round((current + (command === 'zoomIn' ? .1 : -.1)) * 10) / 10));
        guest.view.setZoomFactor(zoom);
        dispatch({ type: 'update', id: active.id, changes: { zoom } });
        break;
      }
      case 'bookmark': bookmarkPage(); break;
      case 'bookmarks':
      case 'history':
      case 'siteData': if (!privateMode || command !== 'siteData') setLibrary(command); break;
      case 'close':
        closeTab(active.id);
        requestAnimationFrame(() => strip.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
        break;
      case 'reopen':
        if (!state.closedUrls.length) break;
        setAddressDraft(null);
        setSearch('');
        dispatch({ type: 'reopen', id: 'tab-' + ++nextId.current, embedded });
        break;
      case 'address':
        address.current?.focus();
        address.current?.select();
        break;
      case 'reload': reload(); break;
      case 'back':
      case 'forward': history(command); break;
      case 'next':
      case 'previous': {
        const index = state.tabs.indexOf(active);
        const step = command === 'next' ? 1 : -1;
        selectTab(state.tabs[(index + step + state.tabs.length) % state.tabs.length].id);
        requestAnimationFrame(() => strip.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus());
        break;
      }
    }
  }

  const onGuestAction = useEffectEvent((guestId: number, action: { command: BrowserCommand } | { url: string }) => {
    const guest = [...guests.current.values()].find(guest => guest.ready && guest.view.getWebContentsId() === guestId);
    if (!guest) return;
    if ('command' in action) {
      if (guest === guests.current.get(active.id)) runCommand(action.command);
    }
    else {
      const url = websiteUrl(action.url);
      if (url) {
        openTab(url.href);
        if (windowChrome) windowManager.unminimizeWindow(windowChrome.instanceId);
      }
    }
  });

  useEffect(() => window.stiyaBrowser?.onGuestAction(onGuestAction), []);
  useEffect(() => {
    if (!menuOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      const path = event.composedPath();
      if ((menu.current && path.includes(menu.current)) ||
          (libraryButton.current && path.includes(libraryButton.current))) return;
      setLibrary(view => view === 'menu' ? null : view);
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [menuOpen]);
  useEffect(() => {
    if (!privatePartition) return;
    window.clearTimeout(privateCleanup.current);
    return () => {
      privateCleanup.current = window.setTimeout(() => {
        void window.stiyaBrowser?.disposePrivate?.(privatePartition).catch(() => {});
      }, 0);
    };
  }, [privatePartition]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active.id, state.tabs.length]);

  return (
    <section
      ref={root}
      className="stiya-browser"
      data-private={privateMode}
      aria-label="Stiya Browser"
      onKeyDown={event => {
        if (event.key === 'Escape' && (library || finding)) {
          event.preventDefault();
          event.stopPropagation();
          if (library) closeLibrary();
          else closeFind();
          return;
        }
        const command = shortcutCommand(event);
        if (!command) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) runCommand(command);
      }}
    >
      <div className="stiya-browser__tab-row">
        <div className="stiya-browser__brand" title={privateMode ? "Private browsing" : "Stiya Browser"}
          onPointerDown={windowChrome?.titlePointerDown} onDoubleClick={windowChrome?.toggleMaximize}>
          {privateMode ? <ShieldCheckIcon size={20} aria-label="Private browsing" /> : <img src={stiyaMark} alt="Stiya Browser" />}
        </div>
        <div ref={strip} role="tablist" aria-label="Browser tabs" className="stiya-browser__tab-strip">
          {state.tabs.map(tab => (
            <ChromeTab
              key={tab.id}
              tab={tab}
              active={tab.id === active.id}
              panelId={prefix + '-' + tab.id}
              onSelect={selectTab}
              onClose={closeTab}
              onKeyDown={tabKeyDown}
            />
          ))}
        </div>
        <button className="stiya-browser__new" type="button" title="New tab (Ctrl+T)" aria-label="New tab" onClick={() => openTab()}>
          <PlusIcon size={18} aria-hidden />
        </button>
        <div className="stiya-browser__drag" onPointerDown={windowChrome?.titlePointerDown} onDoubleClick={windowChrome?.toggleMaximize} />
        <div className="stiya-browser__window-controls">{windowChrome?.controls}</div>
      </div>

      <div className="stiya-browser__toolbar">
        <div className="stiya-browser__nav">
          <button type="button" title="Back (Alt+Left)" aria-label="Back" disabled={!active.canGoBack} onClick={() => history('back')}><ArrowLeftIcon size={17} aria-hidden /></button>
          <button type="button" title="Forward (Alt+Right)" aria-label="Forward" disabled={!active.canGoForward} onClick={() => history('forward')}><ArrowRightIcon size={17} aria-hidden /></button>
          {active.loading ? (
            <button type="button" title="Stop loading" aria-label="Stop loading" onClick={() => {
              const guest = guests.current.get(active.id);
              if (guest?.ready) guest.view.stop();
            }}><XIcon size={17} aria-hidden /></button>
          ) : (
            <button type="button" title="Reload (Ctrl+R)" aria-label="Reload" disabled={isHome || !embedded} onClick={reload}><ArrowClockwiseIcon size={17} aria-hidden /></button>
          )}
          <button type="button" title="Home" aria-label="Home" onClick={() => navigate(HOME_URL)}><HouseIcon size={17} aria-hidden /></button>
        </div>
        <form className="stiya-browser__address" onSubmit={event => submit(event, addressValue)}>
          <span className="stiya-browser__site" title={site?.protocol === 'http:' ? 'Connection uses HTTP' : site ? 'Address uses HTTPS' : 'Search or enter an address'}>
            {site ? <GlobeIcon size={16} aria-hidden /> : <MagnifyingGlassIcon size={16} aria-hidden />}
          </span>
          <input
            ref={address}
            aria-label="Search or enter an address"
            placeholder="Search or enter an address"
            autoComplete="off"
            spellCheck={false}
            value={addressValue}
            onFocus={event => event.currentTarget.select()}
            onBlur={() => setAddressDraft(null)}
            onChange={event => setAddressDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                setAddressDraft(null);
                event.currentTarget.blur();
              }
            }}
          />
          {currentPage && <button
            className="stiya-browser__bookmark"
            type="button"
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this page'}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this page (Ctrl+D)'}
            onClick={bookmarkPage}
          ><StarIcon size={17} weight={bookmarked ? 'fill' : 'regular'} aria-hidden /></button>}
        </form>
        <button
          ref={libraryButton}
          className="stiya-browser__library-trigger"
          type="button"
          title="Stiya Browser menu"
          aria-label="Browser menu"
          aria-expanded={menuOpen}
          onClick={() => library === 'menu' ? closeLibrary() : setLibrary('menu')}
        ><DotsThreeVerticalIcon size={20} weight="bold" aria-hidden /></button>
      </div>

      <div className="stiya-browser__pages">
        {active.loading && <div className="stiya-browser__progress" role="progressbar" aria-label="Loading page" />}
        {state.tabs.map(tab => {
          const id = prefix + '-' + tab.id;
          return (
            <div className="stiya-browser__panel" key={tab.id} id={id} role="tabpanel" aria-labelledby={id + '-label'} hidden={tab.id !== active.id} aria-busy={tab.loading}>
              {tab.initialUrl && <BrowserGuest key={tab.guestVersion} id={tab.id} partition={partition} recordHistory={!privateMode} initialUrl={tab.initialUrl} dispatch={dispatch} register={register} />}
              {tab.id === active.id && (isHome || active.error || !embedded) && (
                <div className="stiya-browser__internal">
                  {active.error ? (
                    <div className="stiya-browser__message" role="status">
                      <WarningCircleIcon size={32} aria-hidden />
                      <h2>This page couldn’t load</h2>
                      <p>{displayHost(shownUrl) || 'The page'} · {active.error}</p>
                      <button type="button" onClick={() => navigate(shownUrl)}><ArrowClockwiseIcon size={16} aria-hidden /> Try again</button>
                    </div>
                  ) : isHome ? (
                    <div className="stiya-browser__home">
                      <div className="stiya-browser__mark">{privateMode ? <ShieldCheckIcon size={35} aria-hidden /> : <img src={stiyaMark} alt="" />}</div>
                      <h2>{privateMode ? 'Private browsing' : 'Stiya Browser'}</h2>
                      {privateMode && <p className="stiya-browser__private-copy">This window uses a separate session. Its visits won’t appear in your Stiya history.</p>}
                      <form className="stiya-browser__search" onSubmit={event => submit(event, search)}>
                        <MagnifyingGlassIcon size={20} aria-hidden />
                        <input aria-label="Search the web" placeholder="Search the web" value={search} spellCheck={false} onChange={event => setSearch(event.target.value)} />
                        <button type="submit" aria-label="Search" disabled={!search.trim()}><ArrowRightIcon size={17} aria-hidden /></button>
                      </form>
                      <div className="stiya-browser__shortcuts" aria-label="Quick links">
                        {shortcuts.map(shortcut => (
                          <button type="button" key={shortcut.url} onClick={() => navigate(shortcut.url)}>
                            <span className="stiya-browser__shortcut-icon" aria-hidden>
                              <img src={shortcut.icon} alt="" onError={event => { event.currentTarget.hidden = true; }} />
                              <GlobeIcon size={21} />
                            </span>
                            {shortcut.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="stiya-browser__message">
                      <ArrowSquareOutIcon size={32} aria-hidden />
                      <h2>Open {displayHost(shownUrl)}</h2>
                      <p>Pages open inside Stiya Browser in the desktop app.</p>
                      {!privateMode && <a href={shownUrl} target="_blank" rel="noreferrer" onClick={() => useBrowserLibrary.getState().recordVisit(shownUrl, active.title)}>Open in your browser <ArrowSquareOutIcon size={16} aria-hidden /></a>}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {(library === 'bookmarks' || library === 'history' || library === 'siteData') && <BrowserLibrary
          view={library}
          origin={websiteUrl(active.url)?.origin ?? null}
          onSelect={setLibrary}
          onClose={closeLibrary}
          onOpen={page => { closeLibrary(); navigate(page.url); }}
          privateMode={privateMode}
        />}
        {menuOpen && active.initialUrl && <div className="stiya-browser__menu-hit-area" aria-hidden />}
        {menuOpen && <BrowserMenu menuRef={menu} onAction={runCommand} onClose={closeLibrary} privateMode={privateMode} profile={profile}
          canUsePage={pageReady} canShare={Boolean(currentPage)} canSavePdf={pageReady && Boolean(window.stiyaBrowser?.savePagePdf)} zoom={active.zoom} />}
        {(library === 'downloads' || library === 'groups' || library === 'settings' || library === 'help') && <BrowserTools
          key={library + active.id} panel={library} partition={partition} group={active.group} groups={Array.from(groups, ([name, count]) => ({ name, count }))}
          onGroup={name => dispatch({ type: 'group', id: active.id, name })} onClose={closeLibrary} />}
        {finding && pageReady && <form className="stiya-browser__find" onSubmit={event => {
          event.preventDefault();
          const guest = guests.current.get(active.id);
          if (findText && guest?.ready) guest.view.findInPage(findText, { findNext: false, forward: true });
        }}>
          <input ref={findInput} aria-label="Find in page" placeholder="Find in page" value={findText} onChange={event => {
            const text = event.target.value;
            setFindText(text);
            const guest = guests.current.get(active.id);
            if (!guest?.ready) return;
            if (text) guest.view.findInPage(text, { findNext: true });
            else guest.view.stopFindInPage('clearSelection');
          }} />
          <button type="button" className="stiya-browser__library-icon" aria-label="Previous match" onClick={() => {
            const guest = guests.current.get(active.id);
            if (findText && guest?.ready) guest.view.findInPage(findText, { findNext: false, forward: false });
          }}><ArrowLeftIcon size={16} /></button>
          <button type="submit" className="stiya-browser__library-icon" aria-label="Next match"><ArrowRightIcon size={16} /></button>
          <button type="button" className="stiya-browser__library-icon" aria-label="Close find" onClick={closeFind}><XIcon size={16} /></button>
        </form>}
        {notice && <p className="stiya-browser__notice" role="status">{notice}</p>}
      </div>
    </section>
  );
}
