import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, rm, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import wifi from 'node-wifi';
const exec = promisify(execFile);
const windows = process.platform === 'win32';
const linux = process.platform === 'linux';
wifi.init({ iface: null });
async function run(file, args) {
    const { stdout } = await exec(file, args, { windowsHide: true, timeout: 12000 });
    return stdout;
}
async function wlan(...args) {
    try {
        return await run('netsh', ['wlan', ...args]);
    }
    catch (error) {
        const message = wifiUnavailable([error.stdout, error.stderr].filter(Boolean).join('\n'));
        if (message)
            throw new Error(message);
        throw error;
    }
}
const quality = value => Math.min(100, Math.max(0, Number(value) || 0));
const escapeXml = value => value.replace(/[<>&"']/g, character => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
})[character]);
function wifiUnavailable(output) {
    if (/location|access is denied/i.test(output)) {
        return 'Allow Location access for desktop apps in Windows Settings, then rescan.';
    }
    if (/no wireless interface|wireless local area network service|wlan autoconfig|radio.*off/i.test(output)) {
        return 'Wi-Fi is unavailable. Check that Wi-Fi is enabled in Windows.';
    }
}
export function parseWindowsNetworks(output) {
    const error = wifiUnavailable(output);
    if (error)
        throw new Error(error);
    const networks = [];
    let network;
    for (const line of output.split(/\r?\n/)) {
        const ssid = line.match(/^\s*SSID\s+\d+\s*: ?(.*)$/i);
        if (ssid) {
            network = ssid[1] ? { ssid: ssid[1], signal: 0, security: '', encryption: '' } : undefined;
            if (network)
                networks.push(network);
            continue;
        }
        if (!network)
            continue;
        const signal = line.match(/^\s*Signal\s*:\s*(\d+)\s*%/i);
        const authentication = line.match(/^\s*Authentication\s*:\s*(.*)$/i);
        const encryption = line.match(/^\s*Encryption\s*:\s*(.*)$/i);
        if (signal)
            network.signal = Math.max(network.signal, quality(signal[1]));
        if (authentication)
            network.security = authentication[1].trim();
        if (encryption)
            network.encryption = encryption[1].trim();
    }
    return networks;
}
export function parseWindowsConnection(output) {
    const error = wifiUnavailable(output);
    if (error)
        throw new Error(error);
    const ssid = output.match(/^\s*SSID[ \t]*: ?([^\r\n]*)/im)?.[1];
    const signal = output.match(/^\s*Signal[ \t]*:\s*(\d+)\s*%/im)?.[1];
    return ssid ? { ssid, signal: quality(signal) } : null;
}
async function windowsNetworks() {
    return parseWindowsNetworks(await wlan('show', 'networks', 'mode=bssid'));
}
async function savedWindowsProfiles() {
    const output = await wlan('show', 'profiles');
    return new Set(Array.from(output.matchAll(/^\s*(?:All User|Current User|Group Policy) Profile[ \t]*: ?([^\r\n]*)/gim), match => match[1]));
}
function isOpen(network) {
    return /^(?:open|none|--|\(none\))$/i.test(network.security)
        && (!network.encryption || /^none$/i.test(network.encryption));
}
export async function scanNetworks() {
    const saved = windows ? await savedWindowsProfiles().catch(() => new Set()) : new Set();
    const networks = windows ? await windowsNetworks() : await wifi.scan();
    const strongest = new Map();
    for (const network of networks) {
        if (!network.ssid)
            continue;
        const signal = quality(network.signal ?? network.quality ?? (network.signal_level + 100) * 2);
        if ((strongest.get(network.ssid)?.signal ?? -1) >= signal)
            continue;
        strongest.set(network.ssid, {
            ssid: network.ssid,
            signal,
            isKnown: saved.has(network.ssid),
            security: isOpen(network) ? 'none' : network.security || 'unknown',
        });
    }
    return [...strongest.values()].sort((a, b) => b.signal - a.signal || a.ssid.localeCompare(b.ssid));
}
async function currentConnection() {
    if (windows)
        return parseWindowsConnection(await wlan('show', 'interfaces'));
    const [connection] = await wifi.getCurrentConnections();
    return connection?.ssid ? {
        ssid: connection.ssid,
        signal: quality(connection.quality ?? (connection.signal_level + 100) * 2),
        iface: connection.iface,
    } : null;
}
export async function getWifiStatus() {
    const connection = await currentConnection();
    return {
        wifiConnected: Boolean(connection),
        activeSsid: connection?.ssid ?? null,
        signalStrength: connection?.signal ?? 0,
    };
}
export function windowsProfile(network, password) {
    const open = isOpen(network);
    const personal = /personal/i.test(network.security);
    const authentication = open ? 'open'
        : personal && /WPA2/i.test(network.security) ? 'WPA2PSK'
            : personal && /WPA3/i.test(network.security) ? 'WPA3SAE'
                : personal && /WPA-/i.test(network.security) ? 'WPAPSK'
                    : null;
    if (!authentication) {
        throw new Error('Set up a profile for this network in Windows Wi-Fi settings first.');
    }
    const hexKey = authentication !== 'WPA3SAE' && /^[0-9a-f]{64}$/i.test(password);
    if (!open && !hexKey && (password.length < 8 || password.length > 63)) {
        throw new Error('Enter a Wi-Fi password of 8 to 63 characters.');
    }
    const name = escapeXml(network.ssid);
    const hex = Buffer.from(network.ssid, 'utf8').toString('hex').toUpperCase();
    const encryption = open ? 'none' : /TKIP/i.test(network.encryption) ? 'TKIP' : 'AES';
    const key = open ? '' : '<sharedKey><keyType>' + (hexKey ? 'networkKey' : 'passPhrase')
        + '</keyType><protected>false</protected><keyMaterial>' + escapeXml(password) + '</keyMaterial></sharedKey>';
    return '<?xml version="1.0" encoding="UTF-8"?>'
        + '<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">'
        + '<name>' + name + '</name><SSIDConfig><SSID><hex>' + hex + '</hex></SSID></SSIDConfig>'
        + '<connectionType>ESS</connectionType><connectionMode>manual</connectionMode>'
        + '<MSM><security><authEncryption><authentication>' + authentication + '</authentication>'
        + '<encryption>' + encryption + '</encryption><useOneX>false</useOneX></authEncryption>'
        + key + '</security></MSM></WLANProfile>';
}
async function connectWindows(ssid, password) {
    const saved = await savedWindowsProfiles().catch(() => new Set());
    if (!saved.has(ssid) || password) {
        const networks = await windowsNetworks();
        const network = networks.find(item => item.ssid === ssid);
        if (!network)
            throw new Error('This network is no longer in range. Rescan and try again.');
        const profile = windowsProfile(network, password);
        const directory = await mkdtemp(join(tmpdir(), 'stiya-wifi-'));
        const file = join(directory, 'profile.xml');
        try {
            await writeFile(file, profile, { mode: 0o600 });
            await wlan('add', 'profile', 'filename=' + file, 'user=current');
        }
        catch {
            throw new Error('Windows could not save the Wi-Fi profile.');
        }
        finally {
            await rm(file, { force: true }).catch(() => { });
            await rmdir(directory).catch(() => { });
        }
    }
    await wlan('connect', 'name=' + ssid, 'ssid=' + ssid);
}
async function waitForConnection(matches, message) {
    for (let attempt = 0; attempt < 10; attempt++) {
        if (matches(await currentConnection()))
            return;
        await delay(750);
    }
    throw new Error(message);
}
let changingConnection = false;
async function changeConnection(operation, fallback) {
    if (changingConnection)
        return { success: false, error: 'A Wi-Fi operation is already running.' };
    changingConnection = true;
    try {
        await operation();
        return { success: true };
    }
    catch (error) {
        // Native process errors can contain command arguments, including credentials.
        return { success: false, error: error?.cmd || !error?.message ? fallback : error.message };
    }
    finally {
        changingConnection = false;
    }
}
export function connectWifi({ ssid, password } = {}) {
    if (typeof ssid !== 'string' || !ssid || Buffer.byteLength(ssid) > 32 || /[\x00-\x1f]/.test(ssid)
        || typeof password !== 'string' || password.length > 128 || /[\x00-\x1f]/.test(password)) {
        return { success: false, error: 'Invalid network name or password.' };
    }
    return changeConnection(async () => {
        if (windows)
            await connectWindows(ssid, password);
        else if (linux) {
            const args = ['--wait', '10', 'device', 'wifi', 'connect', ssid];
            if (password)
                args.push('password', password);
            await run('nmcli', args);
        }
        else
            await wifi.connect({ ssid, password });
        await waitForConnection(connection => connection?.ssid === ssid, 'Could not join this network. Check the password and try again.');
    }, 'Could not join this network. Check the password and try again.');
}
export function disconnectWifi() {
    return changeConnection(async () => {
        const connection = await currentConnection();
        if (!connection)
            return;
        if (windows)
            await wlan('disconnect');
        else if (linux && connection.iface)
            await run('nmcli', ['device', 'disconnect', connection.iface]);
        else
            throw new Error('Disconnect this network from your system Wi-Fi settings.');
        await waitForConnection(active => active?.ssid !== connection.ssid, 'Wi-Fi is still connected.');
    }, 'Could not disconnect from Wi-Fi.');
}
