import { AppIcon } from '../AppIcon';
import { useEffect, useRef } from 'react';
import type { WindowInstance } from '../../types';
import { copyWindowPreview } from './copyWindowPreview';

export function WindowThumbnail({ instance }: { instance: WindowInstance }) {
  const frame = useRef<HTMLDivElement>(null);
  const { instanceId, size, state, restoreState, snap, windowOptions } = instance;

  useEffect(() => {
    const target = frame.current;
    if (!target || state === 'opening') return;
    const animation = requestAnimationFrame(() => {
      const source = document.querySelector<HTMLElement>('[data-window-id="' + CSS.escape(instanceId) + '"] [data-window-preview-content]');
      if (!source || target.clientWidth <= 0 || target.clientHeight <= 0) return;
      const full = state === 'maximized' || (state === 'minimized' && restoreState === 'maximized');
      const width = source.clientWidth || (full ? window.innerWidth : snap ? window.innerWidth / 2 : size.width);
      const height = source.clientHeight || ((full || snap ? window.innerHeight - 64 : size.height) - (windowOptions?.hideTitleBar ? 0 : 36));
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(target.clientWidth / width, target.clientHeight / height);
      const copy = copyWindowPreview(source);
      if (!copy) return;
      const { snapshot, scrollPositions } = copy;
      Object.assign(snapshot.style, {
        position: 'absolute', left: (target.clientWidth - width * scale) / 2 + 'px',
        top: (target.clientHeight - height * scale) / 2 + 'px',
        margin: '0', width: width + 'px', height: height + 'px',
        boxSizing: 'border-box', minWidth: '0', minHeight: '0', maxWidth: 'none', maxHeight: 'none',
        transform: 'scale(' + scale + ')', transformOrigin: 'top left', overflow: 'hidden',
        backgroundColor: 'white', pointerEvents: 'none',
      });
      const shadow = target.shadowRoot ?? target.attachShadow({ mode: 'open' });
      shadow.replaceChildren(snapshot);
      for (const { target, left, top } of scrollPositions) {
        target.scrollLeft = left;
        target.scrollTop = top;
      }
    });
    return () => {
      cancelAnimationFrame(animation);
      target.shadowRoot?.replaceChildren(document.createElement('slot'));
    };
  }, [instanceId, size, state, restoreState, snap, windowOptions]);

  return <div className="stiya-taskbar-thumbnail" ref={frame} aria-hidden="true" inert>
    <AppIcon src={instance.icon} alt="" />
  </div>;
}
