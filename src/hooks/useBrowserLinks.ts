import { isValidElement, useCallback, useEffect, useEffectEvent, useRef } from 'react';
import type { AppDefinition } from '../types';
import type { WindowManager } from './useWindowManager';
import { websiteUrl } from '../apps/chrome/browserState';
import { useBrowserLinks } from '../store/useBrowserLinks';

export function useOpenBrowserUrl(manager: WindowManager, browser: AppDefinition, closePanels: () => void) {
  const opening = useRef<string | null>(null);
  useEffect(() => {
    if (manager.windows.some(window => window.instanceId === opening.current)) opening.current = null;
  }, [manager.windows]);

  const openUrl = useCallback((input: string) => {
    const url = websiteUrl(input);
    if (!url || url.username || url.password) return;
    const existing = [...manager.windows].reverse().find(window => window.appId === 'chrome' && window.state !== 'closing'
      && isValidElement<{ privatePartition?: string }>(window.component) && !window.component.props.privatePartition);
    const windowId = existing?.instanceId ?? opening.current ?? manager.openWindow(browser);
    if (!existing) opening.current = windowId;
    useBrowserLinks.getState().enqueue(windowId, url.href);
    manager.unminimizeWindow(windowId);
    closePanels();
  }, [manager, browser, closePanels]);

  const receive = useEffectEvent((url: string) => openUrl(url));
  useEffect(() => {
    const unsubscribe = window.stiyaBrowser?.onOpenUrl?.(receive);
    const onLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button > 1 || !(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!anchor || anchor.hasAttribute('download')) return;
      const url = websiteUrl(anchor.href);
      if (!url || url.username || url.password) return;
      if (url.origin === window.location.origin && !anchor.target && !/^https?:/i.test(anchor.getAttribute('href') || '')) return;
      event.preventDefault();
      receive(url.href);
    };
    document.addEventListener('click', onLink);
    document.addEventListener('auxclick', onLink);
    return () => {
      unsubscribe?.();
      document.removeEventListener('click', onLink);
      document.removeEventListener('auxclick', onLink);
    };
  }, []);
  return openUrl;
}
