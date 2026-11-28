import { useEffect, useState } from 'react';
import { AirplaneIcon, AirplaneTakeoffIcon, BluetoothIcon, BluetoothSlashIcon, CaretRightIcon } from '@phosphor-icons/react';

type Tool = 'connections' | 'bluetooth' | 'display' | 'processes';
export type PowerAction = 'shutdown' | 'restart';
type Radios = { available: boolean; flight: boolean };
declare global {
  interface Window {
    linuxSettings?: {
      run(action: Tool | PowerAction): Promise<void>;
      run(action: 'radios' | 'flight-on' | 'flight-off'): Promise<Radios>;
    };
  }
}

const tileClass = 'flex min-w-0 w-full items-center justify-between gap-2 rounded-full border border-gray-300 px-3 py-6 font-medium text-gray-900 transition hover:bg-gray-100 disabled:opacity-50 sm:px-5';

export function LinuxTool({ tool, label, quick = false }: { tool: Tool; label: string; quick?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bridge = window.linuxSettings;
  if (!bridge && !quick) return null;
  return <span className={quick ? 'w-full min-w-0' : undefined}><button type="button" className={quick ? tileClass : 'stiya-media__button'}
    disabled={busy || !bridge} title={!bridge ? 'Available in the StiyaOS Linux session' : undefined} onClick={async () => {
    if (!bridge) return;
    setBusy(true); setError('');
    try { await bridge.run(tool); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }}>{quick && (bridge ? <BluetoothIcon aria-hidden /> : <BluetoothSlashIcon aria-hidden />)}<span className={quick ? 'truncate' : undefined}>{label}</span>{quick && <CaretRightIcon aria-hidden />}</button>{error && <small role="alert">{error}</small>}</span>;
}

export function FlightSwitch({ quick = false, visible = true }: { quick?: boolean; visible?: boolean }) {
  const [radios, setRadios] = useState<Radios>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!window.linuxSettings || busy || !visible) return;
    let active = true;
    const refresh = () => window.linuxSettings!.run('radios').then(r => { if (active) setRadios(r); })
      .catch(e => { if (active) setError(String(e)); });
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [busy, visible]);
  const bridge = window.linuxSettings;
  if (!bridge && !quick) return null;
  const FlightIcon = radios?.flight ? AirplaneTakeoffIcon : AirplaneIcon;
  return <span className={quick ? 'w-full min-w-0' : undefined}><button type="button"
    className={quick ? tileClass + (radios?.flight ? ' bg-gray-200' : '') : 'stiya-media__button'}
    aria-label="Airplane mode" aria-pressed={!!radios?.flight} disabled={busy || !radios?.available}
    title={!bridge ? 'Available in the StiyaOS Linux session' : radios?.available === false ? 'No wireless radio detected' : undefined}
    onClick={async () => {
      if (!bridge || !radios?.available) return;
      setBusy(true); setError('');
      try { setRadios(await bridge.run(radios.flight ? 'flight-off' : 'flight-on')); }
      catch (e) {
        setError(e instanceof Error ? e.message.replace(/^Error invoking remote method .*?: Error: /, '') : 'Could not change Airplane mode.');
        try { setRadios(await bridge.run('radios')); } catch { /* Keep the last known state. */ }
      }
      finally { setBusy(false); }
    }}>{quick ? <><FlightIcon aria-hidden /><span className="truncate">Airplane mode</span></>
      : <>Airplane mode {radios?.available ? (radios.flight ? 'on' : 'off') : radios ? '(no radio)' : ''}</>}</button>{error && <small role="alert">{error}</small>}</span>;
}
