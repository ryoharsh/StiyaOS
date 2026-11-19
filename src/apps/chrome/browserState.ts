export const HOME_URL = 'about:blank';
export const BROWSER_PARTITION = 'persist:webcontent';

export interface BrowserTab {
  id: string;
  url: string;
  initialUrl: string | null;
  pendingUrl: string | null;
  title: string;
  favicon: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
  guestVersion: number;
  group: string;
  zoom: number;
}

interface BrowserState {
  tabs: BrowserTab[];
  activeId: string;
  closedUrls: string[];
}

type TabUpdate = Partial<Omit<BrowserTab, 'id' | 'initialUrl' | 'guestVersion'>>;

export type BrowserAction =
  | { type: 'open'; tab: BrowserTab }
  | { type: 'select'; id: string }
  | { type: 'group'; id: string; name: string }
  | { type: 'close'; id: string; replacement: BrowserTab }
  | { type: 'reopen'; id: string; embedded: boolean }
  | { type: 'navigate'; id: string; url: string; embedded: boolean }
  | { type: 'update'; id: string; changes: TabUpdate }
  | { type: 'crash'; id: string };

export function websiteUrl(input: string): URL | null {
  try {
    const url = new URL(input);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname ? url : null;
  } catch {
    return null;
  }
}

export const searchEngines = { Google: 'https://www.google.com/search?q=', DuckDuckGo: 'https://duckduckgo.com/?q=', Bing: 'https://www.bing.com/search?q=' };
export type SearchEngine = keyof typeof searchEngines;

export function resolveAddress(input: string, engine: SearchEngine = 'Google'): string | null {
  const value = input.trim();
  if (!value) return null;
  const url = websiteUrl(value);
  if (url) return url.href;

  const hostLike = /^(?:localhost|(?:[a-z\d-]+\.)+[a-z\d-]+|\[[\da-f:]+\])(?::\d+)?(?:[/?#].*)?$/i;
  if (!/\s/.test(value) && hostLike.test(value)) {
    const protocol = /^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])(?=[:/?#]|$)/i.test(value)
      ? 'http:'
      : 'https:';
    const website = websiteUrl(protocol + '//' + value);
    if (website) return website.href;
  }

  return (searchEngines[engine] ?? searchEngines.Google) + encodeURIComponent(value);
}

export function displayHost(url: string): string {
  return websiteUrl(url)?.host ?? '';
}

export function createTab(id: string, url = HOME_URL, embedded = true): BrowserTab {
  const isWebsite = url !== HOME_URL;
  return {
    id,
    url,
    initialUrl: isWebsite && embedded ? url : null,
    pendingUrl: null,
    title: isWebsite ? displayHost(url) : 'New tab',
    favicon: '',
    loading: isWebsite && embedded,
    canGoBack: false,
    canGoForward: false,
    error: null,
    guestVersion: 0,
    group: '',
    zoom: 1,
  };
}

export function initialBrowserState(): BrowserState {
  const tab = createTab('initial');
  return { tabs: [tab], activeId: tab.id, closedUrls: [] };
}

export function browserReducer(state: BrowserState, action: BrowserAction): BrowserState {
  switch (action.type) {
    case 'open':
      return { ...state, tabs: [...state.tabs, action.tab], activeId: action.tab.id };
    case 'select':
      return action.id !== state.activeId && state.tabs.some(tab => tab.id === action.id)
        ? { ...state, activeId: action.id }
        : state;
    case 'group': {
      const index = state.tabs.findIndex(tab => tab.id === action.id);
      const tab = state.tabs[index];
      if (!tab || tab.group === action.name) return state;
      const tabs = state.tabs.filter(entry => entry !== tab);
      const last = action.name ? tabs.findLastIndex(entry => entry.group === action.name) : -1;
      tabs.splice(last < 0 ? index : last + 1, 0, { ...tab, group: action.name });
      return { ...state, tabs };
    }
    case 'close': {
      const index = state.tabs.findIndex(tab => tab.id === action.id);
      if (index < 0) return state;
      const closed = state.tabs[index];
      const tabs = state.tabs.filter(tab => tab !== closed);
      if (!tabs.length) tabs.push(action.replacement);
      const url = closed.pendingUrl ?? closed.url;
      return {
        tabs,
        activeId: state.activeId === closed.id ? tabs[Math.min(index, tabs.length - 1)].id : state.activeId,
        closedUrls: websiteUrl(url) ? [url, ...state.closedUrls].slice(0, 10) : state.closedUrls,
      };
    }
    case 'reopen': {
      const [url, ...closedUrls] = state.closedUrls;
      if (!url) return state;
      const tab = createTab(action.id, url, action.embedded);
      return { tabs: [...state.tabs, tab], activeId: tab.id, closedUrls };
    }
    case 'navigate':
    case 'update':
    case 'crash': {
      const index = state.tabs.findIndex(tab => tab.id === action.id);
      if (index < 0) return state;
      const tab = state.tabs[index];
      let changes: Partial<BrowserTab>;
      if (action.type === 'update') {
        changes = action.changes;
      } else if (action.type === 'crash') {
        changes = {
          url: tab.pendingUrl ?? tab.url,
          pendingUrl: null,
          initialUrl: null,
          guestVersion: tab.guestVersion + 1,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          error: 'The page process stopped.',
        };
      } else if (action.embedded && (tab.initialUrl || action.url !== HOME_URL)) {
        changes = {
          initialUrl: tab.initialUrl ?? action.url,
          pendingUrl: action.url,
          loading: true,
          error: null,
        };
      } else {
        changes = {
          url: action.url,
          title: displayHost(action.url) || 'New tab',
          error: null,
        };
      }
      const keys = Object.keys(changes) as (keyof BrowserTab)[];
      if (keys.every(key => Object.is(tab[key], changes[key]))) return state;
      const tabs = [...state.tabs];
      tabs[index] = { ...tab, ...changes };
      return { ...state, tabs };
    }
  }
}
