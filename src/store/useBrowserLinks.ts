import { create } from 'zustand';
import { websiteUrl } from '../apps/chrome/browserState';

interface BrowserLink { windowId: string; url: string }

// Queue links until the destination Browser has finished opening and mounted.
export const useBrowserLinks = create<{
  pending: BrowserLink[];
  enqueue: (windowId: string, url: string) => void;
  take: (windowId: string) => BrowserLink[];
}>(set => ({
  pending: [],
  enqueue: (windowId, input) => {
    const url = websiteUrl(input);
    if (!url || url.username || url.password) return;
    set(state => ({ pending: [...state.pending, { windowId, url: url.href }] }));
  },
  take: windowId => {
    let links: BrowserLink[] = [];
    set(state => {
      links = state.pending.filter(link => link.windowId === windowId);
      return links.length ? { pending: state.pending.filter(link => link.windowId !== windowId) } : state;
    });
    return links;
  },
}));
