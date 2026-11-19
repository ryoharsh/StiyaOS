import type { ReactNode } from 'react';
import { CheckIcon, InfoIcon, WarningIcon, XIcon, type Icon } from '@phosphor-icons/react';
import './media.css';

export function MediaHeader({ title, icon: Icon, actions, children }: {
  title: string;
  icon: Icon;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return <header className="stiya-media__header">
    <div className="stiya-media__header-bar">
      <div className="stiya-media__brand"><span><Icon size={21} aria-hidden /></span><h1>{title}</h1></div>
      {actions && <div className="stiya-media__actions">{actions}</div>}
    </div>
    {children}
  </header>;
}

export function MediaToast({ notice, dismiss }: {
  notice: { type: 'success' | 'error' | 'info'; message: string };
  dismiss: () => void;
}) {
  const Icon = notice.type === 'success' ? CheckIcon : notice.type === 'error' ? WarningIcon : InfoIcon;
  return <div className="stiya-media__toast" data-kind={notice.type}>
    <span className="stiya-media__toast-icon"><Icon size={17} weight="bold" aria-hidden /></span>
    <span role={notice.type === 'error' ? 'alert' : 'status'}>{notice.message}</span>
    <button type="button" className="stiya-media__icon" aria-label="Dismiss notification" onClick={dismiss}><XIcon size={16} aria-hidden /></button>
  </div>;
}
