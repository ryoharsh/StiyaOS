import { AppIcon } from '../AppIcon';
import React, { memo, useEffect, useState } from 'react';
import { DesktopContextMenu } from './DesktopContextMenu';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import type { PanelManager } from '../../hooks/usePanelManager';
import type { AppDefinition, BatteryStatus, PanelKey } from '../../types';
import type { WindowManager } from '../../hooks/useWindowManager';
import StiyaBot from '../StiyaBot';
import { WifiPanel } from '../WifiPanel';
import { BluetoothPanel } from '../BluetoothPanel';
import { useAppManager } from '../../context/useAppManager';
import { StartMenuContent } from './StartMenuContent';
import { useDesktopNotifications } from '../../store/useDesktopNotifications';
import { useClockStore } from '../../apps/clock/clockStore';
import { FlightSwitch, type PowerAction } from '../LinuxControls';
import { BluetoothIcon, CaretRightIcon, GearIcon, PowerIcon, SpeakerHighIcon, SunIcon, WifiHighIcon, WifiSlashIcon } from '@phosphor-icons/react';
import { useSetupStore } from '../../store/useSetupStore';
import { ProfileAvatar } from '../ProfileAvatar';
import { HorizontalSlider } from '../HorizontalSlider';

// ─── Shared panel wrapper (Preserved & Enhanced with Win11 transitions) ─────
function Panel({ children, className = '', visible, panel }: { children: React.ReactNode; className?: string; visible: boolean; panel: NonNullable<PanelKey> }) {
  return (
    <div
      inert={!visible}
      data-stiya-panel={panel}
      className={`stiya-shell-panel absolute z-40000 border border-white/50 backdrop-blur-2xl rounded-3xl shadow-2xl transition-all duration-300 ${visible ? 'win11-open pointer-events-auto' : 'win11-close opacity-0 pointer-events-none'
        } ${className}`}
    >
      {children}
    </div>
  );
}

// ─── Right Menu (Quick Settings) ─────────────────────────────────────────
interface RightMenuProps {
  battery: BatteryStatus | null;
  onWifiClick: () => void;
  onBluetoothClick: () => void;
  visible: boolean;
}

function PowerMenu() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<PowerAction>();
  const [error, setError] = useState('');
  const bridge = window.linuxSettings;

  async function requestPower(action: PowerAction) {
    if (!bridge || pending) return;
    setPending(action);
    setError('');
    try {
      await bridge.run(action);
    } catch {
      setError(action === 'shutdown' ? 'Linux could not shut down.' : 'Linux could not restart.');
      setPending(undefined);
    }
  }

  return <div className="relative h-full shrink-0">
    <button type="button" aria-label="Power options" aria-expanded={open}
      onClick={() => setOpen(!open)}
      className="flex h-full items-center rounded-e-3xl rounded-s-xl bg-white px-5 py-4 text-gray-900 shadow-lg shadow-gray-200 transition hover:bg-gray-50">
      <PowerIcon aria-hidden />
    </button>
    {open && <div className="absolute top-full right-0 z-10 mt-2 w-44 space-y-1 rounded-2xl border border-gray-200 bg-white p-2 text-gray-900 shadow-xl">
      {bridge ? <>
        <button type="button" disabled={!!pending} onClick={() => void requestPower('shutdown')}
          className="block w-full rounded-xl px-3 py-2 text-left hover:bg-gray-100 disabled:opacity-50">
          {pending === 'shutdown' ? 'Shutting down…' : 'Shut down'}
        </button>
        <button type="button" disabled={!!pending} onClick={() => void requestPower('restart')}
          className="block w-full rounded-xl px-3 py-2 text-left hover:bg-gray-100 disabled:opacity-50">
          {pending === 'restart' ? 'Restarting…' : 'Restart'}
        </button>
      </> : <p className="px-3 py-2 text-xs text-gray-600">Power options are available in the StiyaOS Linux session.</p>}
      {error && <p role="alert" className="px-3 py-1 text-xs text-red-700">{error}</p>}
    </div>}
  </div>;
}

export const RightMenu = memo(function RightMenu({ battery, onWifiClick, onBluetoothClick, visible }: RightMenuProps) {
  const [volume, setVolume] = useState(80);
  const [wifiOn, setWifiOn] = useState(false);
  const brightness = useStiyaSettings(state => state.preferences.brightness);
  const setBrightness = (value: number) => useStiyaSettings.getState().update("brightness", Math.round(value));

  const [connectedWifi, setConnectedWifi] = useState<string | null>(null);


  const wizardData = useSetupStore((s) => s.wizardData);
  const appManager = useAppManager();

  useEffect(() => {
    if (!visible || !window.networkAPI) return;
    let disposed = false;
    let checkingStatus = false;

    const checkNetworkStatus = async () => {
      if (checkingStatus) return;
      checkingStatus = true;

      try {
        const status = await window.networkAPI.getStatus();
        if (disposed) return;

        setWifiOn(!!status.wifiConnected);
        setConnectedWifi(status.wifiConnected ? status.activeSsid : null);

      } catch (err) {
        console.error(err);
      } finally {
        checkingStatus = false;
      }
    };

    checkNetworkStatus();

    const timer = setInterval(checkNetworkStatus, 3000);

    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [visible]);

  const BatteryIcon = ({ level, charging }: { level: number; charging: boolean; }) => {
    return (
      <div className="flex items-center gap-2 relative text-[#0c0b0c] text-xs">
        {!charging && <div className="relative w-5 h-3 border-1 border-[#0c0b0c] rounded-sm">
          <div className="absolute top-0 left-0 h-full bg-[#0c0b0c]" style={{ width: `${level}%` }}></div>
        </div>}
        {charging && (
          <div className="-mx-1 text-green-700">
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" />
            </svg>
          </div>
        )}
        <span>{Math.round(level)}%</span>
      </div>
    );
  };

  return (
    <Panel panel="rightMenu" visible={visible} className="right-3 sm:right-5 bottom-20 w-[min(22.5rem,94vw)] bg-white/75 p-4 space-y-3">
      <div className="flex items-center h-20 gap-2 text-sm">
        <div className={`flex items-center font-medium justify-between px-5 w-full py-4 h-full rounded-s-3xl rounded-e-xl bg-white shadow-gray-200 shadow-lg hover:scale-96 transition ease-in-out duration-200`}>
          <div className="flex items-center gap-4">
            <ProfileAvatar width={40} height={40} alt="User Profile Picture" className="w-12 h-12 rounded-full object-cover" />
            <p className="text-md text-gray-900">{wizardData.pcName}</p>
          </div>
          <button className="text-xs px-3 text-gray-900 py-2 bg-gray-200 rounded-xl hover:scale-110 transition ease-in-out duration-200">Log out</button>
        </div>
        {visible && <PowerMenu />}
      </div>

      <div className="p-3 bg-white rounded-3xl mt-2 shadow-gray-200 shadow-lg">
        <div className="flex items-center gap-3 text-sm">
          <div onClick={onWifiClick} className={`flex items-center font-medium justify-between px-5 w-full py-6 rounded-full hover:scale-96 ${wifiOn ? 'bg-gray-200 text-gray-900 border-none' : 'bg-none border-1 border-gray-200 text-gray-900'} transition duration-200 ease-in-out`}>
            <div className="flex items-center gap-4">
              {wifiOn ? <WifiHighIcon /> : <WifiSlashIcon />}
              <p>WiFi</p>
              {connectedWifi && (
                <p className="text-[10px] text-gray-500 truncate max-w-24">
                  {connectedWifi}
                </p>
              )}
            </div>
            <CaretRightIcon />
          </div>
          <button type="button" onClick={onBluetoothClick} className="flex min-w-0 w-full items-center justify-between gap-2 rounded-full border border-gray-300 px-3 py-6 font-medium text-gray-900 transition hover:bg-gray-100 sm:px-5">
            <BluetoothIcon aria-hidden /><span className="truncate">Bluetooth</span><CaretRightIcon aria-hidden />
          </button>
        </div>
        <div className="flex items-center gap-3 text-sm mt-3">
          <FlightSwitch quick visible={visible} />
          <button type="button" onClick={() => appManager.openApp('developer')}
            className="flex items-center font-medium justify-center px-5 w-full py-6 rounded-full hover:scale-96 bg-gray-800 border-[1.5px] border-gray-300 text-white transition duration-200 ease-in-out">
            Hire Developer
          </button>
        </div>
      </div>

      <div className="p-3 bg-white rounded-3xl mt-2 shadow-gray-200 shadow-lg gap-4 flex flex-col">
        <HorizontalSlider value={brightness} onChange={setBrightness} svgIcon={<SunIcon />} />
        <HorizontalSlider value={volume} onChange={setVolume} svgIcon={<SpeakerHighIcon />} />
      </div>

      <div className="flex items-center justify-between mt-2 bg-white p-4 rounded-3xl shadow-gray-200 shadow-lg">
        {battery && <BatteryIcon level={battery.level} charging={battery.charging} />}
        <div onClick={() => appManager.openApp("settings")} className="bg-gray-200 p-2 rounded-full transition duration-200 ease-in-out hover:scale-110">{<GearIcon />}</div>
      </div>
    </Panel>
  );
});

// ─── Notifications ────────────────────────────────────────────────────────
export const NotificationPanel = memo(function NotificationPanel({ visible }: { visible: boolean }) {
  const items = useDesktopNotifications(state => state.items);
  const remove = useDesktopNotifications(state => state.remove);
  const clear = useDesktopNotifications(state => state.clear);
  const { allApps, openApp } = useAppManager();
  const dismissClock = useClockStore(state => state.dismiss);
  return (
    <Panel panel="notifications" visible={visible} className="right-3 sm:right-3 sm:right-5 bottom-20 w-[min(22.5rem,94vw)] bg-white/90 p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-800 text-md">Notifications</h2>
        <button type="button" disabled={!items.length} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-45" onClick={() => {
          for (const item of items) if (item.clockId) dismissClock(item.clockId);
          clear();
        }}>Clear all</button>
      </div>
      {items.length ? <ul aria-label="Desktop notifications" className="space-y-2 max-h-[min(25rem,60vh)] overflow-y-auto">
        {items.map(item => {
          const app = allApps[item.appId];
          return <li key={item.id} className="flex items-start gap-2 rounded-xl bg-white/80 border border-gray-200/70 p-2">
            <button type="button" onClick={() => openApp(item.appId)} className="flex flex-1 gap-2 min-w-0 p-1 text-left rounded-lg hover:bg-gray-100" title={'Open ' + app?.name}>
              {app && <AppIcon src={app.icon} alt="" className="size-7 shrink-0 object-contain" />}
              <span className="min-w-0">
                <span className="block text-sm font-semibold break-words text-gray-800">{item.title}</span>
                <span className="block text-sm break-words text-gray-600">{item.detail}</span>
                <time className="block text-xs text-gray-500" dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
              </span>
            </button>
            <button type="button" aria-label={'Dismiss ' + item.title} className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg" onClick={() => {
              if (item.clockId) dismissClock(item.clockId);
              remove(item.id);
            }}>×</button>
          </li>;
        })}
      </ul> : <p className="text-sm text-gray-500 text-center py-6">No new notifications</p>}
    </Panel>
  );
});

// ─── DateTime Panel ───────────────────────────────────────────────────────
export const DateTimePanel = memo(function DateTimePanel({ visible }: { visible: boolean }) {
  const hour12 = !useStiyaSettings(state => state.preferences.clock24Hours);
  const [now, setNow] = useState(new Date());
  const [viewed, setViewed] = useState(new Date());
  const [selected, setSelected] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const year = viewed.getFullYear();
  const month = viewed.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const days: { day: number; type: 'prev' | 'curr' | 'next' }[] = [];
  for (let i = 0; i < firstDay; i++) days.push({ day: prevMonthDays - firstDay + i + 1, type: 'prev' });
  for (let i = 1; i <= daysInMonth; i++) days.push({ day: i, type: 'curr' });
  const remaining = 42 - days.length;
  for (let i = 1; i <= remaining; i++) days.push({ day: i, type: 'next' });

  return (
    <Panel panel="dateTime" visible={visible} className="right-5 bottom-20 w-[min(22.5rem,94vw)] bg-white/90 p-4">
      <div className="text-center mb-6">
        <p className="text-4xl text-gray-800 tabular-nums mt-4">{now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12 })}</p>
        <p className="text-xs text-gray-500 mt-1">{selected.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>

      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-medium text-gray-700">{viewed.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
        <div className="flex gap-1">
          <button onClick={() => setViewed(new Date(year, month - 1, 1))} className="p-1 rounded-full hover:bg-gray-100">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <button onClick={() => setViewed(new Date(year, month + 1, 1))} className="p-1 rounded-full hover:bg-gray-100">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-xs text-center">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <div key={d} className="text-gray-400 font-medium py-1">{d}</div>)}
        {days.map((d, i) => {
          const isToday = d.type === 'curr' && d.day === now.getDate() && month === now.getMonth() && year === now.getFullYear();
          const isSelected = d.type === 'curr' && d.day === selected.getDate() && month === selected.getMonth() && year === selected.getFullYear();
          return (
            <button
              key={i} onClick={() => d.type === 'curr' && setSelected(new Date(year, month, d.day))}
              className={['w-8 h-8 mx-auto rounded-full flex items-center justify-center transition-colors', d.type !== 'curr' ? 'text-gray-300' : 'text-gray-700 hover:bg-gray-100', isSelected ? 'bg-indigo-500 text-white hover:bg-indigo-600' : '', isToday && !isSelected ? 'ring-1 ring-indigo-400' : ''].join(' ')}
            >
              {d.day}
            </button>
          );
        })}
      </div>
    </Panel>
  );
});

// ─── OverlayLayer (Always persistent mount allowing closing animations) ─────
interface OverlayLayerProps {
  panels: PanelManager;
  allApps: Record<string, AppDefinition>;
  battery: BatteryStatus | null;
  windowManager: WindowManager;
  onOpenApp: (appId: string) => void;
  onArrangeIcons: () => void;
}

export function OverlayLayer({ panels, allApps, battery, onOpenApp, onArrangeIcons }: OverlayLayerProps) {
  return (
    <>
      <Panel panel="startMenu" visible={panels.isOpen('startMenu')} className="left-1/2 -translate-x-1/2 bottom-20 h-[80vh] max-h-175 w-[min(42rem,96vw)] bg-white/75 flex flex-col overflow-hidden">
        {panels.isOpen('startMenu') && <StartMenuContent allApps={allApps} onAppClick={onOpenApp} onClose={panels.closeAll} />}
      </Panel>
      <RightMenu battery={battery} onWifiClick={() => panels.openPanel('wifi')} onBluetoothClick={() => panels.openPanel('bluetooth')} visible={panels.isOpen('rightMenu')} />
      <NotificationPanel visible={panels.isOpen('notifications')} />
      <DateTimePanel visible={panels.isOpen('dateTime')} />
      {panels.isOpen('contextMenu') && <DesktopContextMenu position={panels.contextMenuPos} onClose={panels.closeAll}
        onSearch={() => panels.openPanel('startMenu')} onArrangeIcons={onArrangeIcons} />}
      <StiyaBot visible={panels.isOpen('bot')} onClose={() => panels.closeAll()} onOpenApp={onOpenApp} />
      <WifiPanel visible={panels.isOpen('wifi')} onBackPressed={() => panels.openPanel('rightMenu')} />
      <BluetoothPanel visible={panels.isOpen('bluetooth')} onBackPressed={() => panels.openPanel('rightMenu')} />
    </>
  );
}
