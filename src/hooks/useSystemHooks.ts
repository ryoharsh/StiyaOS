import { useEffect, useState } from 'react';
import type { BatteryStatus } from '../types';
import { useStiyaSettings } from '../store/useStiyaSettings';
 
export function useBattery(): BatteryStatus | null {
  const [status, setStatus] = useState<BatteryStatus | null>(null);
 
  useEffect(() => {
    if (!('getBattery' in navigator)) return;
 
    type BrowserBattery = EventTarget & { level: number; charging: boolean };
    const batteryNavigator = navigator as Navigator & { getBattery: () => Promise<BrowserBattery> };
    let battery: BrowserBattery | null = null;
    let disposed = false;
 
    const update = () => {
      if (!battery) return;
      setStatus({ level: battery.level * 100, charging: battery.charging });
    };
 
    batteryNavigator.getBattery().then((b) => {
      if (disposed) return;
      battery = b;
      update();
      b.addEventListener('levelchange', update);
      b.addEventListener('chargingchange', update);
    }).catch(() => {});
 
    return () => {
      disposed = true;
      if (battery) {
        battery.removeEventListener('levelchange', update);
        battery.removeEventListener('chargingchange', update);
      }
    };
  }, []);
 
  return status;
}
 
export interface ClockState {
  timeShort: string;   // e.g. "3:42 PM"
  timeFull: string;    // e.g. "03:42:10 PM"
  dateShort: string;   // e.g. "Tue, 23 Jun"
  dateFull: string;    // e.g. "Tuesday, 23 June 2026"
}
 
export function useClock(): ClockState {
  const hour12 = !useStiyaSettings(state => state.preferences.clock24Hours);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return {
      timeShort: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12 }),
      timeFull: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12 }),
      dateShort: now.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short' }),
      dateFull: now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}