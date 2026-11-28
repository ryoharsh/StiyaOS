import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BluetoothIcon, CaretLeftIcon } from '@phosphor-icons/react';
import { LinuxTool } from './LinuxControls';

type Device = { address: string; name: string; paired: boolean; connected: boolean };
type Status = { adapter: 'missing' | 'off' | 'on'; devices: Device[] };
type Action = 'scan' | 'status' | 'power-on' | 'connect' | 'disconnect';

declare global {
  interface Window {
    stiyaBluetooth?: { run(action: Action, address?: string): Promise<Status> };
  }
}

export function BluetoothPanel({ visible, onBackPressed }: { visible: boolean; onBackPressed: () => void }) {
  const [status, setStatus] = useState<Status>();
  const [pending, setPending] = useState<Action>();
  const [error, setError] = useState('');
  const inProgress = useRef(false);
  const bridge = window.stiyaBluetooth;

  async function run(action: Action, address?: string) {
    if (!bridge || inProgress.current) return;
    inProgress.current = true;
    setPending(action);
    setError('');
    try {
      const result = await bridge.run(action, address);
      setStatus(result);
      if (action === 'connect' && !result.devices.some(device => device.address === address && device.connected)) {
        setError('The device did not connect. Check that it is nearby and ready to pair.');
      }
      if (action === 'disconnect' && result.devices.some(device => device.address === address && device.connected)) {
        setError('The device is still connected.');
      }
    } catch {
      setError(action === 'connect' ? 'Could not connect. Use Bluetooth Manager if your device asks for a PIN or confirmation.'
        : action === 'power-on' ? 'Could not turn on Bluetooth. Check Airplane mode and the adapter.'
        : action === 'disconnect' ? 'Could not disconnect the device.' : 'Could not read Bluetooth devices.');
    } finally {
      inProgress.current = false;
      setPending(undefined);
    }
  }

  const scanOnOpen = useEffectEvent(() => void run('scan'));
  useEffect(() => { if (visible) scanOnOpen(); }, [visible]);

  const devices = [...(status?.devices ?? [])].sort((a, b) =>
    Number(b.connected) - Number(a.connected) || Number(b.paired) - Number(a.paired) || a.name.localeCompare(b.name));

  return <div data-stiya-panel="bluetooth" inert={!visible}
    className={`absolute z-40000 right-3 sm:right-5 bottom-20 w-[min(20rem,94vw)] bg-white/75 p-4 flex flex-col border border-white/50 backdrop-blur-2xl rounded-3xl shadow-2xl transition-all duration-300 ${visible ? 'win11-open pointer-events-auto' : 'win11-close opacity-0 pointer-events-none'}`}>
    <div className="flex items-center justify-between rounded-2xl p-2.5 bg-white shadow-sm">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBackPressed} aria-label="Back to quick settings" className="p-1.5 hover:bg-gray-100 rounded-xl transition-colors"><CaretLeftIcon /></button>
        <span className="text-sm font-medium text-gray-800">Bluetooth</span>
      </div>
      <button type="button" disabled={!bridge || !!pending} onClick={() => void run(status?.adapter === 'off' ? 'power-on' : 'scan')}
        className="text-xs px-2.5 py-1.5 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors text-gray-700 font-medium disabled:opacity-50">
        {pending === 'scan' ? 'Scanning…' : status?.adapter === 'off' ? 'Turn on' : 'Rescan'}
      </button>
    </div>
    {error && <p role="alert" className="text-[11px] text-red-500 mt-2 px-1">{error}</p>}
    <div className="mt-2 space-y-1.5 overflow-y-auto max-h-60 pr-0.5" style={{ scrollbarWidth: 'none' }}>
      {devices.map(device => <div key={device.address} className={`p-3 rounded-2xl w-full flex flex-col shadow-sm bg-white border ${device.connected ? 'border-indigo-200/60' : 'border-transparent hover:bg-gray-50'}`}>
        <div className="flex gap-3 w-full items-start">
          <BluetoothIcon className="mt-0.5 shrink-0 text-gray-700" aria-hidden />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-900 truncate">{device.name}</p>
            <p className="text-[10px] text-gray-500">{device.connected ? 'Connected' : device.paired ? 'Paired' : 'Available'}</p>
          </div>
        </div>
        <button type="button" disabled={!!pending} onClick={() => void run(device.connected ? 'disconnect' : 'connect', device.address)}
          className="text-[11px] font-medium px-3 py-1.5 mt-2 w-fit self-end text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all disabled:opacity-50">
          {device.connected ? 'Disconnect' : device.paired ? 'Connect' : 'Pair and connect'}
        </button>
      </div>)}
      {!devices.length && !pending && <p className="text-xs text-gray-500 text-center py-6 bg-white/50 rounded-2xl">
        {!bridge ? 'Bluetooth is available in the StiyaOS Linux session.' : status?.adapter === 'missing' ? 'No Bluetooth adapter found.' : status?.adapter === 'off' ? 'Bluetooth is off.' : status?.adapter === 'on' ? 'No devices found. Put your device in pairing mode and rescan.' : null}
      </p>}
    </div>
    {bridge && status?.adapter === 'on' && <div className="mt-2 self-end text-xs"><LinuxTool tool="bluetooth" label="Bluetooth Manager" /></div>}
  </div>;
}
