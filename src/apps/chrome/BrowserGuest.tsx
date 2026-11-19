import { memo, useCallback, type Dispatch } from 'react';
import { useBrowserLibrary } from './browserLibrary';
import { HOME_URL, displayHost, websiteUrl, type BrowserAction } from './browserState';

export interface GuestHandle {
  view: Electron.WebviewTag;
  ready: boolean;
}

interface BrowserGuestProps {
  id: string;
  partition: string;
  recordHistory: boolean;
  initialUrl: string;
  dispatch: Dispatch<BrowserAction>;
  register: (id: string, guest: GuestHandle | null) => void;
}

export default memo(function BrowserGuest({ id, partition, recordHistory, initialUrl, dispatch, register }: BrowserGuestProps) {
  const attach = useCallback((view: Electron.WebviewTag | null) => {
    if (!view) return;
    const guest = { view, ready: false };
    const update = (changes: Extract<BrowserAction, { type: 'update' }>['changes']) => {
      dispatch({ type: 'update', id, changes });
    };
    const history = () => {
      if (guest.ready) update({ canGoBack: view.canGoBack(), canGoForward: view.canGoForward() });
    };
    let committed = HOME_URL;
    let visitId: string | null = null;
    const library = useBrowserLibrary.getState();
    const updateTitle = (title: string) => {
      update({ title });
      if (visitId) library.titleVisit(visitId, title);
    };
    const commit = (url: string, inPage = false) => {
      if (url !== HOME_URL && !websiteUrl(url)) return;
      committed = url;
      update(inPage ? { url } : {
        url,
        pendingUrl: null,
        title: displayHost(url) || 'New tab',
        favicon: '',
        error: null,
      });
      visitId = !recordHistory || url === HOME_URL ? null : library.recordVisit(url, inPage && guest.ready ? view.getTitle() : undefined);
      history();
    };

    const onAttach = () => { guest.ready = true; };
    const onReady = () => {
      guest.ready = true;
      const title = committed !== HOME_URL ? view.getTitle() : null;
      if (title) updateTitle(title);
      history();
    };
    const onNavigate = (event: Electron.DidNavigateEvent) => commit(event.url);
    const onInPage = (event: Electron.DidNavigateInPageEvent) => {
      if (event.isMainFrame) commit(event.url, true);
    };
    const onStart = (event: Electron.DidStartNavigationEvent | Electron.DidRedirectNavigationEvent) => {
      if (!event.isMainFrame || event.isInPlace) return;
      if (event.url === HOME_URL || websiteUrl(event.url)) {
        update({ pendingUrl: event.url, loading: true, error: null });
      }
    };
    const onStop = () => {
      if (guest.ready && view.isLoadingMainFrame()) return;
      history();
      update({ loading: false, pendingUrl: null });
    };
    const onFail = (event: Electron.DidFailLoadEvent) => {
      if (event.isMainFrame && event.errorCode !== -3) {
        update({
          url: websiteUrl(event.validatedURL)?.href ?? committed,
          pendingUrl: null,
          loading: false,
          error: event.errorDescription || 'This page could not be loaded.',
        });
      }
    };
    const onTitle = (event: Electron.PageTitleUpdatedEvent) => {
      updateTitle(committed === HOME_URL ? 'New tab' : event.title || displayHost(committed));
    };
    const onIcon = (event: Electron.PageFaviconUpdatedEvent) => {
      const favicon = event.favicons.find(url => websiteUrl(url) ||
        /^data:image\/(?:png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon);base64,/i.test(url));
      update({ favicon: favicon ?? '' });
    };
    const onCrash = () => {
      guest.ready = false;
      dispatch({ type: 'crash', id });
    };

    view.addEventListener('did-attach', onAttach);
    view.addEventListener('dom-ready', onReady);
    view.addEventListener('did-start-navigation', onStart);
    view.addEventListener('did-redirect-navigation', onStart);
    view.addEventListener('did-navigate', onNavigate);
    view.addEventListener('did-navigate-in-page', onInPage);
    view.addEventListener('did-stop-loading', onStop);
    view.addEventListener('did-fail-load', onFail);
    view.addEventListener('page-title-updated', onTitle);
    view.addEventListener('page-favicon-updated', onIcon);
    view.addEventListener('render-process-gone', onCrash);
    register(id, guest);
    view.setAttribute('src', initialUrl);

    return () => {
      view.removeEventListener('did-attach', onAttach);
      view.removeEventListener('dom-ready', onReady);
      view.removeEventListener('did-start-navigation', onStart);
      view.removeEventListener('did-redirect-navigation', onStart);
      view.removeEventListener('did-navigate', onNavigate);
      view.removeEventListener('did-navigate-in-page', onInPage);
      view.removeEventListener('did-stop-loading', onStop);
      view.removeEventListener('did-fail-load', onFail);
      view.removeEventListener('page-title-updated', onTitle);
      view.removeEventListener('page-favicon-updated', onIcon);
      view.removeEventListener('render-process-gone', onCrash);
      register(id, null);
    };
  }, [dispatch, id, initialUrl, recordHistory, register]);

  return (
    <webview
      ref={attach}
      className="stiya-browser__guest"
      partition={partition}
      webpreferences="contextIsolation=yes,nodeIntegration=no,sandbox=yes"
      allowpopups={true}
    />
  );
});
