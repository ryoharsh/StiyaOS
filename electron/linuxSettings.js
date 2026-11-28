import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
let radioChangePending = false;

async function readRadios() {
  const { stdout } = await run('/usr/sbin/rfkill', ['--json', '--output', 'SOFT,HARD'], {
    env: { ...process.env, LC_ALL: 'C' },
    timeout: 4000,
  });
  const radios = stdout.trim() ? JSON.parse(stdout).rfkilldevices ?? [] : [];
  return {
    available: radios.length > 0,
    flight: radios.length > 0 && radios.every(radio => radio.soft === 'blocked'),
  };
}
const programs = new Map([
  ['connections', ['/usr/bin/foot', '/usr/bin/nmtui']],
  ['bluetooth', ['/usr/bin/blueman-manager']],
  ['display', ['/usr/bin/wdisplays']],
  ['processes', ['/usr/bin/xfce4-taskmanager']],
]);

export async function linuxSetting(action) {
  if (action === 'shutdown' || action === 'restart') {
    await run('/usr/bin/busctl', ['--system', '--timeout=10s', 'call',
      'org.freedesktop.login1', '/org/freedesktop/login1', 'org.freedesktop.login1.Manager',
      action === 'shutdown' ? 'PowerOff' : 'Reboot', 'b', 'false'], { timeout: 12000 });
    return;
  }
  if (action === 'radios') return readRadios();
  if (action === 'flight-on' || action === 'flight-off') {
    if (radioChangePending) throw new Error('A radio change is already in progress.');
    radioChangePending = true;
    try {
      const before = await readRadios();
      if (!before.available) throw new Error('No wireless radio detected.');
      const enabled = action === 'flight-on';
      try {
        await run('/usr/sbin/rfkill', [enabled ? 'block' : 'unblock', 'all'], { timeout: 4000 });
      } catch {
        throw new Error('Linux could not change the wireless radios. Check that this is the active desktop session.');
      }
      const after = await readRadios();
      if (!after.available || after.flight !== enabled) throw new Error('The wireless radios did not reach the requested state.');
      return after;
    } finally {
      radioChangePending = false;
    }
  }
  const command = programs.get(action);
  if (!command) throw new Error('Unknown Linux setting');
  if (action === 'bluetooth' && process.env.WAYLAND_DISPLAY) {
    // BlueZ pairing prompts can be started by D-Bus outside Electron's process tree.
    await run('/usr/bin/dbus-update-activation-environment', ['--systemd', 'WAYLAND_DISPLAY']);
  }
  // Wait for the native window to close so startup failures reach the caller.
  await new Promise((resolve, reject) => {
    const child = spawn(command[0], command.slice(1), { stdio: 'ignore' });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('Linux utility exited with status ' + code)));
  });
}
