import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { websiteUrl, type SearchEngine } from './browserState';

export type LibraryView = 'bookmarks' | 'history' | 'siteData';
export type BrowserCommand = 'new' | 'close' | 'reopen' | 'address' | 'reload' | 'next' | 'previous'
  | 'back' | 'forward' | 'bookmark' | 'window' | 'privateWindow' | 'downloads' | 'find' | 'print' | 'zoomIn' | 'zoomOut' | 'zoomReset' | LibraryView;

export interface BrowserDownload {
  id: number;
  name: string;
  received: number;
  total: number;
  state: string;
}

export interface CookieSite {
  domain: string;
  count: number;
}

export type ClearSiteData = { kind: 'site'; origin: string } | { kind: 'allSites' | 'cache' };

declare global {
  interface Window {
    stiyaBrowser?: {
      onOpenUrl?: (callback: (url: string) => void) => () => void;
      onDownloadFinished?: (callback: (download: { id: number; name: string; state: 'completed' | 'interrupted' }) => void) => () => void;
      onGuestAction: (callback: (guestId: number, action: { command: BrowserCommand } | { url: string }) => void) => () => void;
      disposePrivate?: (partition: string) => Promise<void>;
      savePagePdf?: (id: number) => Promise<boolean>;
      listDownloads?: (partition: string) => Promise<BrowserDownload[]>;
      listCookieSites?: () => Promise<CookieSite[]>;
      clearSiteData?: (request: ClearSiteData) => Promise<void>;
    };
  }
}

export interface SavedPage {
  url: string;
  title: string;
}

interface HistoryVisit extends SavedPage {
  id: string;
  visitedAt: number;
}

interface BrowserLibraryState {
  bookmarks: SavedPage[];
  visits: HistoryVisit[];
  searchEngine: SearchEngine;
  setSearchEngine: (engine: SearchEngine) => void;
  toggleBookmark: (url: string, title: string) => void;
  renameBookmark: (url: string, title: string) => void;
  removeBookmark: (url: string) => void;
  recordVisit: (url: string, title?: string) => string | null;
  titleVisit: (id: string, title: string) => void;
  removeVisit: (id: string) => void;
  clearHistory: () => void;
}

export function savedAddress(input: string): string | null {
  const url = websiteUrl(input);
  if (!url) return null;
  url.username = '';
  url.password = '';
  return url.href;
}

function pageTitle(url: string, title?: string) {
  return title?.trim().slice(0, 300) || new URL(url).host;
}

export const useBrowserLibrary = create<BrowserLibraryState>()(
  persist(
    (set, get) => ({
      bookmarks: [],
      visits: [],
      searchEngine: 'Google',
      setSearchEngine: (searchEngine) => set({ searchEngine }),
      toggleBookmark: (input, title) => {
        const url = savedAddress(input);
        if (!url) return;
        set(state => ({
          bookmarks: state.bookmarks.some(page => page.url === url)
            ? state.bookmarks.filter(page => page.url !== url)
            : [{ url, title: pageTitle(url, title) }, ...state.bookmarks],
        }));
      },
      renameBookmark: (url, title) => {
        set(state => ({
          bookmarks: state.bookmarks.map(page => page.url === url ? { ...page, title: pageTitle(url, title) } : page),
        }));
      },
      removeBookmark: (url) => set(state => ({ bookmarks: state.bookmarks.filter(page => page.url !== url) })),
      recordVisit: (input, title) => {
        const url = savedAddress(input);
        if (!url) return null;
        const now = Date.now();
        const last = get().visits[0];
        if (last?.url === url && now - last.visitedAt < 3000) return last.id;
        const id = crypto.randomUUID?.() ?? (now.toString(36) + Math.random().toString(36).slice(2));
        set(state => ({
          visits: [{ id, url, title: pageTitle(url, title), visitedAt: now }, ...state.visits].slice(0, 1000),
        }));
        return id;
      },
      titleVisit: (id, title) => {
        const visit = get().visits.find(item => item.id === id);
        if (!visit) return;
        const updated = pageTitle(visit.url, title);
        if (visit.title === updated) return;
        set(state => ({ visits: state.visits.map(item => item.id === id ? { ...item, title: updated } : item) }));
      },
      removeVisit: (id) => set(state => ({ visits: state.visits.filter(visit => visit.id !== id) })),
      clearHistory: () => set({ visits: [] }),
    }),
    {
      name: 'stiya-browser-library',
      partialize: ({ bookmarks, visits, searchEngine }) => ({ bookmarks, visits, searchEngine }),
    },
  ),
);
