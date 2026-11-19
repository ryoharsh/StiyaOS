import { memo, type KeyboardEvent } from 'react';
import { GlobeIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react';
import type { BrowserTab } from '../browserState';

interface ChromeTabProps {
  tab: BrowserTab;
  active: boolean;
  panelId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, id: string) => void;
}

export default memo(function ChromeTab({ tab, active, panelId, onSelect, onClose, onKeyDown }: ChromeTabProps) {
  const title = tab.error ? 'Page unavailable' : tab.title;
  return (
    <div className="stiya-browser__tab" data-active={active}>
      <button
        type="button"
        id={panelId + '-label'}
        role="tab"
        aria-selected={active}
        aria-controls={panelId}
        tabIndex={active ? 0 : -1}
        className="stiya-browser__tab-label"
        title={tab.group ? tab.group + ' / ' + title : title}
        onClick={() => onSelect(tab.id)}
        onAuxClick={event => {
          if (event.button === 1) {
            event.preventDefault();
            onClose(tab.id);
          }
        }}
        onKeyDown={event => onKeyDown(event, tab.id)}
      >
        {tab.loading ? (
          <span className="stiya-browser__spinner" aria-label="Loading" />
        ) : tab.error ? (
          <WarningCircleIcon size={16} className="stiya-browser__tab-error" aria-hidden />
        ) : tab.favicon ? (
          <span className="stiya-browser__favicon">
            <GlobeIcon size={15} aria-hidden />
            <img
              key={tab.favicon}
              src={tab.favicon}
              alt=""
              referrerPolicy="no-referrer"
              onError={event => { event.currentTarget.hidden = true; }}
            />
          </span>
        ) : (
          <GlobeIcon size={15} aria-hidden />
        )}
        {tab.group && <span className="stiya-browser__tab-group" title={tab.group}>{tab.group}</span>}
        <span className="stiya-browser__tab-title">{title}</span>
      </button>
      <button
        type="button"
        className="stiya-browser__tab-close"
        title="Close tab"
        aria-label={'Close ' + title}
        onClick={() => onClose(tab.id)}
      >
        <XIcon size={13} aria-hidden />
      </button>
    </div>
  );
});
