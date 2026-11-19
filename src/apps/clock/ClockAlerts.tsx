import { useEffect, useRef } from 'react';
import { AlarmIcon, TimerIcon, XIcon } from '@phosphor-icons/react';
import { enableClockSound, playAlarmSound, playClockChime, useClockStore } from './clockStore';
import './clock.css';
import { useStiyaSettings } from "../../store/useStiyaSettings";
import { useDesktopNotifications } from '../../store/useDesktopNotifications';

export default function ClockAlerts() {
  const notices = useClockStore(state => state.notices);
  const banners = useStiyaSettings(state => state.preferences.clockBanners);
  const sounds = useStiyaSettings(state => state.preferences.clockSounds);
  const dismiss = useClockStore(state => state.dismiss);
  const seen = useRef(new Set<string>());
  const stopAlarm = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    const check = useClockStore.getState().tick;
    const unlock = () => enableClockSound();
    const interval = window.setInterval(check, 400);
    window.addEventListener('pointerdown', unlock, { once: true, passive: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  useEffect(() => {
    const arrived = notices.filter(notice => !seen.current.has(notice.id));
    for (const notice of arrived) {
      useDesktopNotifications.getState().post({ id: notice.id, clockId: notice.id, appId: 'clock', title: notice.kind === 'alarm' ? 'Clock alarm' : 'Clock timer', detail: notice.label });
    }
    if (sounds && arrived.some(notice => notice.kind === 'timer')) playClockChime();
    if (sounds && arrived.some(notice => notice.kind === 'alarm')) {
      stopAlarm.current?.();
      stopAlarm.current = playAlarmSound();
    } else if (!sounds || !notices.some(notice => notice.kind === 'alarm')) {
      stopAlarm.current?.();
      stopAlarm.current = undefined;
    }
    seen.current = new Set(notices.map(notice => notice.id));
  }, [notices, sounds]);

  useEffect(() => () => {
    stopAlarm.current?.();
    stopAlarm.current = undefined;
    seen.current.clear();
  }, []);

  return banners && notices.length ? (
    <div className="stiya-clock-notices" aria-label="Clock alerts">
      {notices.map(notice => {
        const Icon = notice.kind === 'alarm' ? AlarmIcon : TimerIcon;
        return <div key={notice.id} className="stiya-clock-notice">
          <span className="stiya-clock-notice-icon"><Icon size={22} aria-hidden /></span>
          <div role="alert"><small>{notice.kind === 'alarm' ? 'Clock alarm' : 'Clock timer'}</small><strong>{notice.label}</strong></div>
          <button type="button" aria-label={notice.kind === 'alarm' ? 'Dismiss alarm' : 'Dismiss timer'} onClick={() => dismiss(notice.id)}><XIcon size={18} aria-hidden /></button>
        </div>;
      })}
    </div>
  ) : null;
}
