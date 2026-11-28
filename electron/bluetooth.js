import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
let scanning;

async function control(args, seconds = 8) {
  const { stdout } = await run('/usr/bin/bluetoothctl', ['--timeout', String(seconds), ...args], {
    timeout: (seconds + 2) * 1000,
    env: { ...process.env, LC_ALL: 'C' },
  });
  return stdout;
}

function parseDevices(output) {
  return Array.from(output.matchAll(/^Device ([0-9a-f:]{17})(?: (.*))?$/gim),
    ([, address, name]) => [address.toUpperCase(), name || address]);
}

async function listDevices() {
  const adapter = await control(['show']).catch(error => {
    if (/No default controller/i.test(error.stdout ?? '')) return '';
    throw error;
  });
  if (!/^Controller /m.test(adapter)) return { adapter: 'missing', devices: [] };
  if (!/^[ \t]*Powered: yes\s*$/m.test(adapter)) return { adapter: 'off', devices: [] };
  const [all, paired, connected] = await Promise.all([
    control(['devices']), control(['devices', 'Paired']), control(['devices', 'Connected']),
  ]);
  const names = new Map([...parseDevices(all), ...parseDevices(paired), ...parseDevices(connected)]);
  const pairedDevices = new Map(parseDevices(paired));
  const connectedDevices = new Map(parseDevices(connected));
  return { adapter: 'on', devices: [...names].map(([address, name]) => ({
    address, name, paired: pairedDevices.has(address), connected: connectedDevices.has(address),
  })) };
}

export async function bluetoothAction(action, address) {
  if (action === 'status') return listDevices();
  if (action === 'power-on') {
    await control(['power', 'on']);
    return listDevices();
  }
  if (action === 'scan') {
    const status = await listDevices();
    if (status.adapter !== 'on') return status;
    scanning ??= control(['scan', 'on'], 8).catch(error => {
      if (!/Discovery started|InProgress/i.test(error.stdout ?? '')) throw error;
    }).finally(() => { scanning = undefined; });
    await scanning;
    return listDevices();
  }
  if (action !== 'connect' && action !== 'disconnect') throw new Error('Unknown Bluetooth action');
  if (typeof address !== 'string' || !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(address)) {
    throw new Error('Invalid Bluetooth device');
  }
  const status = await listDevices();
  const device = status.devices.find(item => item.address === address);
  if (!device) throw new Error('Device is unavailable. Rescan and try again.');
  if (action === 'connect' && !device.paired && !device.connected) {
    // Use the system pairing agent for devices that ask for confirmation or a PIN.
    await control(['pair', address], 28);
    const result = await listDevices();
    if (result.devices.some(item => item.address === address && item.connected)) return result;
  }
  await control([action, address], 20);
  return listDevices();
}
