import { useCallback, useEffect, useState } from 'react';
import type { ContextMenuPosition, PanelKey } from '../types';
 
export function usePanelManager() {
  const [activePanel, setActivePanel] = useState<PanelKey>(null);
  const [contextMenuPos, setContextMenuPos] = useState<ContextMenuPosition>({ x: 0, y: 0 });
 
  const openPanel = useCallback((key: PanelKey) => {
    setActivePanel(key);
  }, []);
 
  const closeAll = useCallback(() => {
    setActivePanel(null);
  }, []);
 
  const togglePanel = useCallback((key: PanelKey) => {
    setActivePanel(prev => (prev === key ? null : key));
  }, []);
 
  const openContextMenu = useCallback((x: number, y: number, appId?: string) => {
    setContextMenuPos({ x, y, appId });
    setActivePanel('contextMenu');
  }, []);
 
  useEffect(() => {
    if (!activePanel) return;
    const selectors = '[data-stiya-panel="' + activePanel + '"], [data-stiya-panel-trigger="' + activePanel + '"]';
    let frame = 0;
    function dismissOutside(event: Event) {
      if (event.composedPath().some(node => node instanceof Element && node.matches(selectors))) return;
      closeAll();
    }
    function closeForEmbeddedPage() {
      if (document.activeElement?.matches('iframe, webview')) closeAll();
    }
    function onBlur() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(closeForEmbeddedPage);
    }
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('click', dismissOutside, true);
    document.addEventListener('focusin', closeForEmbeddedPage);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('focusin', closeForEmbeddedPage);
      window.removeEventListener('blur', onBlur);
      cancelAnimationFrame(frame);
    };
  }, [activePanel, closeAll]);

  return {
    activePanel,
    contextMenuPos,
    openPanel,
    closeAll,
    togglePanel,
    openContextMenu,
    isOpen: (key: PanelKey) => activePanel === key,
  };
}
 
export type PanelManager = ReturnType<typeof usePanelManager>;