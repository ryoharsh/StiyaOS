import { createRequire } from "node:module";
import * as os from "os";
import fs from "fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { copyFile, lstat, mkdir, mkdtemp, open, readdir, realpath, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
import { dirname, join as join$1 } from "path";
import { constants } from "node:fs";
import { BrowserWindow, app, dialog, globalShortcut, ipcMain, net, session, shell, webContents } from "electron";
import { fileURLToPath } from "url";
//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod), cb = null), mod.exports);
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
var __require = /* @__PURE__ */ createRequire(import.meta.url);
//#endregion
//#region electron/linuxSettings.js
var run$2 = promisify(execFile);
var radioChangePending = false;
async function readRadios() {
	const { stdout } = await run$2("/usr/sbin/rfkill", [
		"--json",
		"--output",
		"SOFT,HARD"
	], {
		env: {
			...process.env,
			LC_ALL: "C"
		},
		timeout: 4e3
	});
	const radios = stdout.trim() ? JSON.parse(stdout).rfkilldevices ?? [] : [];
	return {
		available: radios.length > 0,
		flight: radios.length > 0 && radios.every((radio) => radio.soft === "blocked")
	};
}
var programs = new Map([
	["connections", ["/usr/bin/foot", "/usr/bin/nmtui"]],
	["bluetooth", ["/usr/bin/blueman-manager"]],
	["display", ["/usr/bin/wdisplays"]],
	["processes", ["/usr/bin/xfce4-taskmanager"]]
]);
async function linuxSetting(action) {
	if (action === "shutdown" || action === "restart") {
		await run$2("/usr/bin/busctl", [
			"--system",
			"--timeout=10s",
			"call",
			"org.freedesktop.login1",
			"/org/freedesktop/login1",
			"org.freedesktop.login1.Manager",
			action === "shutdown" ? "PowerOff" : "Reboot",
			"b",
			"false"
		], { timeout: 12e3 });
		return;
	}
	if (action === "radios") return readRadios();
	if (action === "flight-on" || action === "flight-off") {
		if (radioChangePending) throw new Error("A radio change is already in progress.");
		radioChangePending = true;
		try {
			if (!(await readRadios()).available) throw new Error("No wireless radio detected.");
			const enabled = action === "flight-on";
			try {
				await run$2("/usr/sbin/rfkill", [enabled ? "block" : "unblock", "all"], { timeout: 4e3 });
			} catch {
				throw new Error("Linux could not change the wireless radios. Check that this is the active desktop session.");
			}
			const after = await readRadios();
			if (!after.available || after.flight !== enabled) throw new Error("The wireless radios did not reach the requested state.");
			return after;
		} finally {
			radioChangePending = false;
		}
	}
	const command = programs.get(action);
	if (!command) throw new Error("Unknown Linux setting");
	if (action === "bluetooth" && process.env.WAYLAND_DISPLAY) await run$2("/usr/bin/dbus-update-activation-environment", ["--systemd", "WAYLAND_DISPLAY"]);
	await new Promise((resolve, reject) => {
		const child = spawn(command[0], command.slice(1), { stdio: "ignore" });
		child.once("error", reject);
		child.once("exit", (code) => code === 0 ? resolve() : reject(/* @__PURE__ */ new Error("Linux utility exited with status " + code)));
	});
}
//#endregion
//#region electron/bluetooth.js
var run$1 = promisify(execFile);
var scanning;
async function control(args, seconds = 8) {
	const { stdout } = await run$1("/usr/bin/bluetoothctl", [
		"--timeout",
		String(seconds),
		...args
	], {
		timeout: (seconds + 2) * 1e3,
		env: {
			...process.env,
			LC_ALL: "C"
		}
	});
	return stdout;
}
function parseDevices(output) {
	return Array.from(output.matchAll(/^Device ([0-9a-f:]{17})(?: (.*))?$/gim), ([, address, name]) => [address.toUpperCase(), name || address]);
}
async function listDevices() {
	const adapter = await control(["show"]).catch((error) => {
		if (/No default controller/i.test(error.stdout ?? "")) return "";
		throw error;
	});
	if (!/^Controller /m.test(adapter)) return {
		adapter: "missing",
		devices: []
	};
	if (!/^[ \t]*Powered: yes\s*$/m.test(adapter)) return {
		adapter: "off",
		devices: []
	};
	const [all, paired, connected] = await Promise.all([
		control(["devices"]),
		control(["devices", "Paired"]),
		control(["devices", "Connected"])
	]);
	const names = new Map([
		...parseDevices(all),
		...parseDevices(paired),
		...parseDevices(connected)
	]);
	const pairedDevices = new Map(parseDevices(paired));
	const connectedDevices = new Map(parseDevices(connected));
	return {
		adapter: "on",
		devices: [...names].map(([address, name]) => ({
			address,
			name,
			paired: pairedDevices.has(address),
			connected: connectedDevices.has(address)
		}))
	};
}
async function bluetoothAction(action, address) {
	if (action === "status") return listDevices();
	if (action === "power-on") {
		await control(["power", "on"]);
		return listDevices();
	}
	if (action === "scan") {
		const status = await listDevices();
		if (status.adapter !== "on") return status;
		scanning ??= control(["scan", "on"], 8).catch((error) => {
			if (!/Discovery started|InProgress/i.test(error.stdout ?? "")) throw error;
		}).finally(() => {
			scanning = void 0;
		});
		await scanning;
		return listDevices();
	}
	if (action !== "connect" && action !== "disconnect") throw new Error("Unknown Bluetooth action");
	if (typeof address !== "string" || !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(address)) throw new Error("Invalid Bluetooth device");
	const device = (await listDevices()).devices.find((item) => item.address === address);
	if (!device) throw new Error("Device is unavailable. Rescan and try again.");
	if (action === "connect" && !device.paired && !device.connected) {
		await control(["pair", address], 28);
		const result = await listDevices();
		if (result.devices.some((item) => item.address === address && item.connected)) return result;
	}
	await control([action, address], 20);
	return listDevices();
}
//#endregion
//#region node_modules/node-wifi/src/env.js
var require_env = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	module.exports = Object.assign(process.env, {
		LANG: "en_US.UTF-8",
		LC_ALL: "en_US.UTF-8",
		LC_MESSAGES: "en_US.UTF-8"
	});
}));
//#endregion
//#region node_modules/node-wifi/src/utils/network-utils.js
var require_network_utils = /* @__PURE__ */ __commonJSMin(((exports) => {
	var channels = {};
	var frequency = 2412;
	for (let i = 1; i < 15; i++) {
		channels[i] = frequency.toString();
		frequency = frequency + 5;
	}
	frequency = 5180;
	for (let j = 36; j <= 64; j += 2) {
		channels[j] = frequency.toString();
		frequency += 10;
	}
	frequency = 5500;
	for (let k = 100; k <= 144; k += 2) {
		channels[k] = frequency.toString();
		frequency += 10;
	}
	frequency = 5745;
	for (let l = 149; l <= 161; l += 2) {
		channels[l] = frequency.toString();
		frequency += 10;
	}
	frequency = 5825;
	for (let m = 165; m <= 173; m += 4) {
		channels[m] = frequency.toString();
		frequency += 20;
	}
	function frequencyFromChannel(channelId) {
		return channels[parseInt(channelId)];
	}
	function dBFromQuality(quality) {
		return parseFloat(quality) / 2 - 100;
	}
	function qualityFromDB(db) {
		return 2 * (parseFloat(db) + 100);
	}
	exports.frequencyFromChannel = frequencyFromChannel;
	exports.dBFromQuality = dBFromQuality;
	exports.qualityFromDB = qualityFromDB;
}));
//#endregion
//#region node_modules/node-wifi/src/windows-scan.js
var require_windows_scan = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$9 = __require("child_process").execFile;
	var networkUtils = require_network_utils();
	var env = require_env();
	function scanWifi(config, callback) {
		try {
			execFile$9("netsh", [
				"wlan",
				"show",
				"networks",
				"mode=Bssid"
			], { env }, (err, scanResults) => {
				if (err) {
					callback && callback(err);
					return;
				}
				scanResults = scanResults.toString("utf8").split("\r").join("").split("\n").slice(4, scanResults.length);
				let numNetworks = -1;
				let currentLine = 0;
				let networkTmp;
				const networksTmp = [];
				let network;
				const networks = [];
				let i;
				for (i = 0; i < scanResults.length; i++) if (scanResults[i] === "") {
					numNetworks++;
					networkTmp = scanResults.slice(currentLine, i);
					networksTmp.push(networkTmp);
					currentLine = i + 1;
				}
				for (i = 0; i < numNetworks; i++) if (networksTmp[i] && networksTmp[i].length > 0) {
					network = parse(networksTmp[i]);
					networks.push(network);
				}
				callback && callback(null, networks);
			});
		} catch (e) {
			callback && callback(e);
		}
	}
	function parse(networkTmp) {
		const network = {};
		network.mac = networkTmp[4] ? networkTmp[4].match(/.*?:\s(.*)/)[1] : "";
		network.bssid = network.mac;
		network.ssid = networkTmp[0] ? networkTmp[0].match(/.*?:\s(.*)/)[1] : "";
		network.channel = networkTmp[7] ? parseInt(networkTmp[7].match(/.*?:\s(.*)/)[1]) : -1;
		network.frequency = network.channel ? parseInt(networkUtils.frequencyFromChannel(network.channel)) : 0;
		network.signal_level = networkTmp[5] ? networkUtils.dBFromQuality(networkTmp[5].match(/.*?:\s(.*)/)[1]) : Number.MIN_VALUE;
		network.quality = networkTmp[5] ? parseFloat(networkTmp[5].match(/.*?:\s(.*)/)[1]) : 0;
		network.security = networkTmp[2] ? networkTmp[2].match(/.*?:\s(.*)/)[1] : "";
		network.security_flags = networkTmp[3] ? networkTmp[3].match(/.*?:\s(.*)/)[1] : "";
		network.mode = "Unknown";
		return network;
	}
	module.exports = (config) => {
		return (callback) => {
			if (callback) scanWifi(config, callback);
			else return new Promise((resolve, reject) => {
				scanWifi(config, (err, networks) => {
					if (err) reject(err);
					else resolve(networks);
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/windows-connect.js
var require_windows_connect = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var fs$1 = __require("fs");
	var execFile$8 = __require("child_process").execFile;
	var env = require_env();
	var scan = require_windows_scan();
	var path = __require("path");
	var os$1 = __require("os");
	var profileFilename = path.join(os$1.tmpdir(), "nodeWifiConnect.xml");
	function execCommand(cmd, params) {
		return new Promise((resolve, reject) => {
			execFile$8(cmd, params, {
				env,
				shell: true
			}, (err, stdout, stderr) => {
				if (err) {
					err.stdout = stdout;
					err.stderr = stderr;
					reject(err);
				} else resolve(stdout);
			});
		});
	}
	function connectToWifi(config, ap, callback) {
		scan(config)().then((networks) => {
			const selectedAp = networks.find((network) => {
				return network.ssid === ap.ssid;
			});
			if (selectedAp === void 0) throw "SSID not found";
			fs$1.writeFileSync(profileFilename, win32WirelessProfileBuilder(selectedAp, ap.password));
		}).then(() => {
			return execCommand("netsh", [
				"wlan",
				"add",
				"profile",
				`filename=${profileFilename}`
			]);
		}).then(() => {
			const cmd = "netsh";
			const params = [
				"wlan",
				"connect",
				`ssid="${ap.ssid}"`,
				`name="${ap.ssid}"`
			];
			if (config.iface) params.push(`interface="${config.iface}"`);
			return execCommand(cmd, params);
		}).then(() => {
			return execCommand(`del ${profileFilename}`);
		}).then(() => {
			callback && callback();
		}).catch((err) => {
			execFile$8("netsh", [
				"wlan",
				"delete",
				`profile "${ap.ssid}"`
			], { env }, () => {
				callback && callback(err);
			});
		});
	}
	function getHexSsid(plainTextSsid) {
		let i, j, ref, hex = "";
		for (i = j = 0, ref = plainTextSsid.length - 1; ref >= 0 ? j <= ref : j >= ref; i = ref >= 0 ? ++j : --j) hex += plainTextSsid.charCodeAt(i).toString(16);
		return hex;
	}
	function win32WirelessProfileBuilder(selectedAp, key) {
		let profile_content = `<?xml version="1.0"?> <WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1"> <name>${selectedAp.ssid}</name> <SSIDConfig> <SSID> <hex>${getHexSsid(selectedAp.ssid)}</hex> <name>${selectedAp.ssid}</name> </SSID> </SSIDConfig>`;
		if (selectedAp.security.includes("WPA2")) profile_content += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>WPA2PSK</authentication> <encryption>AES</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>passPhrase</keyType> <protected>false</protected> <keyMaterial>${key}</keyMaterial> </sharedKey> </security> </MSM>`;
		else if (selectedAp.security.includes("WPA")) profile_content += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>WPAPSK</authentication> <encryption>TKIP</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>passPhrase</keyType> <protected>false</protected> <keyMaterial>${key}</keyMaterial> </sharedKey> </security> </MSM>`;
		else if (selectedAp.security_flags.includes("WEP")) profile_content += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>open</authentication> <encryption>WEP</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>networkKey</keyType> <protected>false</protected> <keyMaterial>${key}</keyMaterial> </sharedKey> </security> </MSM>`;
		else profile_content += "<connectionType>ESS</connectionType> <connectionMode>manual</connectionMode> <MSM> <security> <authEncryption> <authentication>open</authentication> <encryption>none</encryption> <useOneX>false</useOneX> </authEncryption> </security> </MSM>";
		profile_content += "</WLANProfile>";
		return profile_content;
	}
	module.exports = (config) => {
		return (ap, callback) => {
			if (callback) connectToWifi(config, ap, callback);
			else return new Promise((resolve, reject) => {
				connectToWifi(config, ap, (err) => {
					if (err) reject(err);
					else resolve();
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/windows-disconnect.js
var require_windows_disconnect = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$7 = __require("child_process").execFile;
	var env = require_env();
	function disconnect(config, callback) {
		const cmd = "netsh";
		const params = ["wlan", "disconnect"];
		if (config.iface) params.push(`interface="${config.iface}"`);
		execFile$7(cmd, params, { env }, (err) => {
			callback && callback(err);
		});
	}
	module.exports = (config) => {
		return (callback) => {
			if (callback) disconnect(config, callback);
			else return new Promise((resolve, reject) => {
				disconnect(config, (err) => {
					if (err) reject(err);
					else resolve();
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/windows-current-connections.js
var require_windows_current_connections = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$6 = __require("child_process").execFile;
	var env = require_env();
	var networkUtils = require_network_utils();
	function parseShowInterfaces(stdout) {
		const lines = stdout.split("\r\n");
		const connections = [];
		let i = 3;
		while (lines.length > i + 18) {
			const tmpConnection = {};
			const fields = [
				"name",
				"description",
				"guid",
				"mac",
				"state",
				"ssid",
				"bssid",
				"mode",
				"radio",
				"authentication",
				"encryption",
				"connection",
				"channel",
				"reception",
				"transmission",
				"signal",
				"profil"
			];
			for (let j = 0; j < fields.length; j++) {
				const line = lines[i + j];
				tmpConnection[fields[j]] = line.match(/.*: (.*)/)[1];
			}
			connections.push({
				iface: tmpConnection.name,
				ssid: tmpConnection.ssid,
				bssid: tmpConnection.bssid,
				mac: tmpConnection.bssid,
				mode: tmpConnection.mode,
				channel: parseInt(tmpConnection.channel),
				frequency: parseInt(networkUtils.frequencyFromChannel(parseInt(tmpConnection.channel))),
				signal_level: networkUtils.dBFromQuality(tmpConnection.signal),
				quality: parseFloat(tmpConnection.signal),
				security: tmpConnection.authentication,
				security_flags: tmpConnection.encryption
			});
			i = i + 18;
		}
		return connections;
	}
	function getCurrentConnection(config, callback) {
		execFile$6("netsh", [
			"wlan",
			"show",
			"interfaces"
		], { env }, (err, stdout) => {
			if (err) callback && callback(err);
			else try {
				const connections = parseShowInterfaces(stdout, config);
				callback && callback(null, connections);
			} catch (e) {
				callback && callback(e);
			}
		});
	}
	module.exports = (config) => {
		return (callback) => {
			if (callback) getCurrentConnection(config, callback);
			else return new Promise((resolve, reject) => {
				getCurrentConnection(config, (err, connections) => {
					if (err) reject(err);
					else resolve(connections);
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux-connect.js
var require_linux_connect = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$5 = __require("child_process").execFile;
	var env = require_env();
	function connectToWifi(config, ap, callback) {
		const args = [];
		args.push("-w");
		args.push("10");
		args.push("device");
		args.push("wifi");
		args.push("connect");
		args.push(ap.ssid);
		args.push("password");
		args.push(ap.password);
		if (config.iface) {
			args.push("ifname");
			args.push(config.iface);
		}
		execFile$5("nmcli", args, { env }, (err, resp) => {
			if (resp.includes("Error: ")) err = new Error(resp.replace("Error: ", ""));
			callback && callback(err);
		});
	}
	module.exports = (config) => {
		return (ap, callback) => {
			if (callback) connectToWifi(config, ap, callback);
			else return new Promise((resolve, reject) => {
				connectToWifi(config, ap, (err) => {
					if (err) reject(err);
					else resolve();
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux-disconnect.js
var require_linux_disconnect = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$4 = __require("child_process").execFile;
	var env = require_env();
	function disconnect(config, callback) {
		const args = [];
		args.push("device");
		args.push("disconnect");
		if (config.iface) args.push(config.iface);
		execFile$4("nmcli", args, { env }, (err) => {
			callback && callback(err);
		});
	}
	module.exports = (config) => {
		return (callback) => {
			if (callback) disconnect(config, callback);
			else return new Promise((resolve, reject) => {
				disconnect(config, (err) => {
					if (err) reject(err);
					else resolve();
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux-delete.js
var require_linux_delete = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$3 = __require("child_process").execFile;
	var env = require_env();
	function deleteConnection(config, ap, callback) {
		const args = [];
		args.push("connection");
		args.push("delete");
		args.push("id");
		args.push(ap.ssid);
		execFile$3("nmcli", args, env, (err) => {
			callback && callback(err);
		});
	}
	module.exports = (config) => {
		return (ap, callback) => {
			if (callback) deleteConnection(config, ap, callback);
			else return new Promise((resolve, reject) => {
				deleteConnection(config, ap, (err) => {
					if (err) reject(err);
					else resolve();
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux-current-connections.js
var require_linux_current_connections = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execFile$2 = __require("child_process").execFile;
	var networkUtils = require_network_utils();
	var env = require_env();
	function getCurrentConnection(config, callback) {
		const args = [];
		args.push("--terse");
		args.push("--fields");
		args.push("active,ssid,bssid,mode,chan,freq,signal,security,wpa-flags,rsn-flags,device");
		args.push("device");
		args.push("wifi");
		if (config.iface) {
			args.push("list");
			args.push("ifname");
			args.push(config.iface);
		}
		execFile$2("nmcli", args, { env }, (err, scanResults) => {
			if (err) {
				callback && callback(err);
				return;
			}
			const lines = scanResults.split("\n");
			const networks = [];
			for (let i = 0; i < lines.length; i++) if (lines[i] != "") {
				const fields = lines[i].replace(/\\:/g, "&&").split(":");
				if (fields[0] == "yes") networks.push({
					iface: fields[10].replace(/&&/g, ":"),
					ssid: fields[1].replace(/&&/g, ":"),
					bssid: fields[2].replace(/&&/g, ":"),
					mac: fields[2].replace(/&&/g, ":"),
					mode: fields[3].replace(/&&/g, ":"),
					channel: parseInt(fields[4].replace(/&&/g, ":")),
					frequency: parseInt(fields[5].replace(/&&/g, ":")),
					signal_level: networkUtils.dBFromQuality(fields[6].replace(/&&/g, ":")),
					quality: parseFloat(fields[6].replace(/&&/g, ":")),
					security: fields[7].replace(/&&/g, ":"),
					security_flags: {
						wpa: fields[8].replace(/&&/g, ":"),
						rsn: fields[9].replace(/&&/g, ":")
					}
				});
			}
			callback && callback(null, networks);
		});
	}
	module.exports = (config) => {
		return (callback) => {
			if (callback) getCurrentConnection(config, callback);
			else return new Promise((resolve, reject) => {
				getCurrentConnection(config, (err, connections) => {
					if (err) reject(err);
					else resolve(connections);
				});
			});
		};
	};
}));
//#endregion
//#region node_modules/node-wifi/src/utils/executer.js
var require_executer = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var { execFile: execFile$1 } = __require("child_process");
	var env = require_env();
	module.exports = ({ cmd, args }) => new Promise((resolve, reject) => {
		execFile$1(cmd, args, { env }, (error, output) => {
			if (error) reject(error);
			else resolve(output);
		});
	});
}));
//#endregion
//#region node_modules/node-wifi/src/utils/promiser.js
var require_promiser = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var extractArgs = (allArgs) => {
		const callbackIndex = allArgs.length - 1;
		if (callbackIndex >= 0 && typeof allArgs[callbackIndex] === "function") return {
			callback: allArgs[callbackIndex],
			args: allArgs.slice(0, callbackIndex)
		};
		return {
			callback: null,
			args: allArgs
		};
	};
	module.exports = (func) => (config) => (...allArgs) => {
		const { args, callback } = extractArgs(allArgs);
		if (typeof callback === "function") func(config, ...args).then((response) => {
			callback(null, response);
		}).catch((error) => {
			callback(error);
		});
		else return func(config, ...args);
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux/scan/command.js
var require_command$4 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var command = (config) => {
		const args = [
			"--terse",
			"--fields",
			"active,ssid,bssid,mode,chan,freq,signal,security,wpa-flags,rsn-flags",
			"device",
			"wifi",
			"list"
		];
		if (config.iface) {
			args.push("ifname");
			args.push(config.iface);
		}
		return {
			cmd: "nmcli",
			args
		};
	};
	module.exports = command;
}));
//#endregion
//#region node_modules/node-wifi/src/utils/percentage-db.js
var require_percentage_db = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var percentageFromDB = (db) => 2 * (parseFloat(db) + 100);
	var dBFromPercentage = (quality) => parseFloat(quality) / 2 - 100;
	module.exports = {
		percentageFromDB,
		dBFromPercentage
	};
}));
//#endregion
//#region node_modules/node-wifi/src/linux/scan/parser.js
var require_parser$3 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var { dBFromPercentage } = require_percentage_db();
	var matchBssid = (line) => line.match(/[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}/);
	var parse = (stdout) => stdout.split("\n").filter((line) => line !== "" && line.includes(":")).filter((line) => matchBssid(line)).map((line) => {
		const match = matchBssid(line);
		const bssid = match[0].replace(/\\:/g, ":");
		const [active, ssid, bssidAlreadyProcessed, mode, channel, frequency, quality, security, security_flags_wpa, security_flags_rsn] = line.replace(match[0]).split(":");
		return {
			ssid,
			bssid,
			mac: bssid,
			mode,
			channel: parseInt(channel),
			frequency: parseInt(frequency),
			signal_level: dBFromPercentage(quality),
			quality: parseInt(quality),
			security: security !== "(none)" ? security : "none",
			security_flags: {
				wpa: security_flags_wpa,
				rsn: security_flags_rsn
			}
		};
	});
	module.exports = parse;
}));
//#endregion
//#region node_modules/node-wifi/src/linux-scan.js
var require_linux_scan = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execute = require_executer();
	var promiser = require_promiser();
	var command = require_command$4();
	var parse = require_parser$3();
	var scanWifi = (config) => execute(command(config)).then((output) => parse(output));
	module.exports = promiser(scanWifi);
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/connect/command.js
var require_command$3 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var command = (config, accessPoint) => {
		const args = ["-setairportnetwork"];
		args.push(config.iface || "en0");
		args.push(accessPoint.ssid);
		args.push(accessPoint.password);
		return {
			cmd: "/usr/sbin/networksetup",
			args
		};
	};
	module.exports = command;
}));
//#endregion
//#region node_modules/node-wifi/src/mac-connect.js
var require_mac_connect = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execute = require_executer();
	var promiser = require_promiser();
	var connectWifiCommand = require_command$3();
	var connectWifi = (config, accessPoint) => execute(connectWifiCommand(config, accessPoint));
	module.exports = promiser(connectWifi);
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/scan/command.js
var require_command$2 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var command = () => ({
		cmd: "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport",
		args: ["--scan"]
	});
	module.exports = command;
}));
//#endregion
//#region node_modules/node-wifi/src/utils/frequency-from-channel.js
var require_frequency_from_channel = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var channels = {};
	var frequency = 2412;
	for (let i = 1; i < 15; i++) {
		channels[i] = frequency;
		frequency = frequency + 5;
	}
	frequency = 5180;
	for (let j = 36; j <= 64; j += 2) {
		channels[j] = frequency;
		frequency += 10;
	}
	frequency = 5500;
	for (let k = 100; k <= 144; k += 2) {
		channels[k] = frequency;
		frequency += 10;
	}
	frequency = 5745;
	for (let l = 149; l <= 161; l += 2) {
		channels[l] = frequency;
		frequency += 10;
	}
	frequency = 5825;
	for (let m = 165; m <= 173; m += 4) {
		channels[m] = frequency;
		frequency += 20;
	}
	module.exports = (channel) => channels[parseInt(channel)];
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/scan/parser.js
var require_parser$2 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var { percentageFromDB } = require_percentage_db();
	var frequencyFromChannel = require_frequency_from_channel();
	var isNotEmpty = (line) => line.trim() !== "";
	var parseSecurity = (security) => {
		const securities = security === "NONE" ? [{
			protocole: "NONE",
			flag: ""
		}] : security.split(" ").map((s) => s.match(/(.*)\((.*)\)/)).filter(Boolean).map(([, protocole, flag]) => ({
			protocole,
			flag
		}));
		return {
			security: securities.map((s) => s.protocole).join(" "),
			security_flags: securities.filter((s) => s.flag).map((s) => `(${s.flag})`)
		};
	};
	var parse = (stdout) => {
		const [, ...otherLines] = stdout.split("\n");
		return otherLines.filter(isNotEmpty).map((line) => line.trim()).map((line) => {
			const match = line.match(/(.*)\s+([a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}|)\s+(-[0-9]+)\s+([0-9]+).*\s+([A-Z]+)\s+([a-zA-Z-]+)\s+([A-Z0-9(,)\s/]+)/);
			if (match) {
				const [, ssid, bssid, rssi, channelStr, ht, countryCode, security] = match;
				const channel = parseInt(channelStr);
				return {
					mac: bssid,
					bssid,
					ssid: ssid.trim(),
					channel,
					frequency: frequencyFromChannel(channel),
					signal_level: rssi,
					quality: percentageFromDB(rssi),
					...parseSecurity(security)
				};
			}
			return false;
		}).filter(Boolean);
	};
	module.exports = parse;
}));
//#endregion
//#region node_modules/node-wifi/src/mac-scan.js
var require_mac_scan = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execute = require_executer();
	var promiser = require_promiser();
	var command = require_command$2();
	var parse = require_parser$2();
	var scanWifi = (config) => execute(command(config)).then((output) => parse(output));
	module.exports = promiser(scanWifi);
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/delete/command.js
var require_command$1 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var command = (config, accessPoint) => {
		const args = ["-removepreferredwirelessnetwork"];
		args.push(config.iface || "en0");
		args.push(accessPoint.ssid);
		return {
			cmd: "/usr/sbin/networksetup",
			args
		};
	};
	module.exports = command;
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/delete/parser.js
var require_parser$1 = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var parse = (stdout) => {
		if (stdout && stdout.includes("was not found in the preferred networks list")) throw new Error(stdout.trim());
	};
	module.exports = parse;
}));
//#endregion
//#region node_modules/node-wifi/src/mac-delete.js
var require_mac_delete = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execute = require_executer();
	var promiser = require_promiser();
	var command = require_command$1();
	var parse = require_parser$1();
	var disconnectWifi = (config, accessPoint) => execute(command(config, accessPoint)).then((output) => parse(output));
	module.exports = promiser(disconnectWifi);
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/current-connections/command.js
var require_command = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var command = () => ({
		cmd: "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport",
		args: ["--getinfo"]
	});
	module.exports = command;
}));
//#endregion
//#region node_modules/node-wifi/src/macOS/current-connections/parser.js
var require_parser = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var { percentageFromDB } = require_percentage_db();
	var frequencyFromChannel = require_frequency_from_channel();
	var agrCtlRSSIRegex = /[ ]*agrCtlRSSI: (.*)/;
	var BSSIDRegex = /[ ]*BSSID: ([0-9A-Fa-f:]*)/;
	var SSIDRegex = /[ ]*SSID: (.*)/;
	var securityRegex = /[ ]*link auth: (.*)/;
	var channelRegex = /[ ]*channel: (.*)/;
	var formatMacAddress = (mac) => mac.split(":").map((part) => part.length === 1 ? `0${part}` : part).join(":");
	var parse = (stdout) => {
		const lines = stdout.split("\n");
		const connections = [];
		let connection = {};
		lines.forEach((line) => {
			const matchAgrCtlRSSI = line.match(agrCtlRSSIRegex);
			if (matchAgrCtlRSSI) {
				connection.signal_level = parseInt(matchAgrCtlRSSI[1]);
				connection.quality = percentageFromDB(connection.signal_level);
				return;
			}
			const matchBSSID = line.match(BSSIDRegex);
			if (matchBSSID) {
				connection.bssid = formatMacAddress(matchBSSID[1]);
				connection.mac = connection.bssid;
				return;
			}
			const matchSSID = line.match(SSIDRegex);
			if (matchSSID) {
				connection.ssid = matchSSID[1];
				return;
			}
			const matchSecurity = line.match(securityRegex);
			if (matchSecurity) {
				connection.security = matchSecurity[1];
				connection.security_flags = [];
				return;
			}
			const matchChannel = line.match(channelRegex);
			if (matchChannel) {
				connection.channel = matchChannel[1];
				connection.frequency = frequencyFromChannel(connection.channel);
				connections.push(connection);
				connection = {};
			}
		});
		return connections;
	};
	module.exports = parse;
}));
//#endregion
//#region node_modules/node-wifi/src/mac-current-connections.js
var require_mac_current_connections = /* @__PURE__ */ __commonJSMin(((exports, module) => {
	var execute = require_executer();
	var promiser = require_promiser();
	var command = require_command();
	var parse = require_parser();
	var currentConnectionWifi = (config) => execute(command(config)).then((output) => parse(output));
	module.exports = promiser(currentConnectionWifi);
}));
//#endregion
//#region electron/wifi.js
var import_wifi = /* @__PURE__ */ __toESM((/* @__PURE__ */ __commonJSMin(((exports) => {
	var windowsConnect = require_windows_connect();
	var windowsScan = require_windows_scan();
	var windowsDisconnect = require_windows_disconnect();
	var windowsGetCurrentConnections = require_windows_current_connections();
	var linuxConnect = require_linux_connect();
	var linuxDisconnect = require_linux_disconnect();
	var linuxDelete = require_linux_delete();
	var linuxGetCurrentConnections = require_linux_current_connections();
	var linuxScan = require_linux_scan();
	var macConnect = require_mac_connect();
	var macScan = require_mac_scan();
	var macDelete = require_mac_delete();
	var macGetCurrentConnections = require_mac_current_connections();
	var config = {
		debug: false,
		iface: null
	};
	function init(options) {
		if (options && options.debug) config.debug = options.debug;
		if (options && options.iface) config.iface = options.iface;
		let scan = () => {
			throw new Error("ERROR : not available for this OS");
		};
		let connect = () => {
			throw new Error("ERROR : not available for this OS");
		};
		let disconnect = () => {
			throw new Error("ERROR : not available for this OS");
		};
		let deleteConnection = () => {
			throw new Error("ERROR : not available for this OS");
		};
		let getCurrentConnections = () => {
			throw new Error("ERROR : not available for this OS");
		};
		switch (process.platform) {
			case "linux":
				connect = linuxConnect(config);
				scan = linuxScan(config);
				disconnect = linuxDisconnect(config);
				deleteConnection = linuxDelete(config);
				getCurrentConnections = linuxGetCurrentConnections(config);
				break;
			case "darwin":
				connect = macConnect(config);
				scan = macScan(config);
				deleteConnection = macDelete(config);
				getCurrentConnections = macGetCurrentConnections(config);
				break;
			case "win32":
				connect = windowsConnect(config);
				scan = windowsScan(config);
				disconnect = windowsDisconnect(config);
				getCurrentConnections = windowsGetCurrentConnections(config);
				break;
			default: throw new Error("ERROR : UNRECOGNIZED OS");
		}
		exports.scan = scan;
		exports.connect = connect;
		exports.disconnect = disconnect;
		exports.deleteConnection = deleteConnection;
		exports.getCurrentConnections = getCurrentConnections;
	}
	exports.init = init;
	exports.scan = () => {
		throw new Error("ERROR : use init before");
	};
	exports.connect = () => {
		throw new Error("ERROR : use init before");
	};
	exports.disconnect = () => {
		throw new Error("ERROR : use init before");
	};
	exports.getCurrentConnections = () => {
		throw new Error("ERROR : use init before");
	};
	exports.deleteConnection = () => {
		throw new Error("ERROR : use init before");
	};
})))(), 1);
var exec$1 = promisify(execFile);
var windows = process.platform === "win32";
var linux = process.platform === "linux";
import_wifi.init({ iface: null });
async function run(file, args) {
	const { stdout } = await exec$1(file, args, {
		windowsHide: true,
		timeout: 12e3
	});
	return stdout;
}
async function wlan(...args) {
	try {
		return await run("netsh", ["wlan", ...args]);
	} catch (error) {
		const message = wifiUnavailable([error.stdout, error.stderr].filter(Boolean).join("\n"));
		if (message) throw new Error(message);
		throw error;
	}
}
var quality = (value) => Math.min(100, Math.max(0, Number(value) || 0));
var escapeXml = (value) => value.replace(/[<>&"']/g, (character) => ({
	"<": "&lt;",
	">": "&gt;",
	"&": "&amp;",
	"\"": "&quot;",
	"'": "&apos;"
})[character]);
function wifiUnavailable(output) {
	if (/location|access is denied/i.test(output)) return "Allow Location access for desktop apps in Windows Settings, then rescan.";
	if (/no wireless interface|wireless local area network service|wlan autoconfig|radio.*off/i.test(output)) return "Wi-Fi is unavailable. Check that Wi-Fi is enabled in Windows.";
}
function parseWindowsNetworks(output) {
	const error = wifiUnavailable(output);
	if (error) throw new Error(error);
	const networks = [];
	let network;
	for (const line of output.split(/\r?\n/)) {
		const ssid = line.match(/^\s*SSID\s+\d+\s*: ?(.*)$/i);
		if (ssid) {
			network = ssid[1] ? {
				ssid: ssid[1],
				signal: 0,
				security: "",
				encryption: ""
			} : void 0;
			if (network) networks.push(network);
			continue;
		}
		if (!network) continue;
		const signal = line.match(/^\s*Signal\s*:\s*(\d+)\s*%/i);
		const authentication = line.match(/^\s*Authentication\s*:\s*(.*)$/i);
		const encryption = line.match(/^\s*Encryption\s*:\s*(.*)$/i);
		if (signal) network.signal = Math.max(network.signal, quality(signal[1]));
		if (authentication) network.security = authentication[1].trim();
		if (encryption) network.encryption = encryption[1].trim();
	}
	return networks;
}
function parseWindowsConnection(output) {
	const error = wifiUnavailable(output);
	if (error) throw new Error(error);
	const ssid = output.match(/^\s*SSID[ \t]*: ?([^\r\n]*)/im)?.[1];
	const signal = output.match(/^\s*Signal[ \t]*:\s*(\d+)\s*%/im)?.[1];
	return ssid ? {
		ssid,
		signal: quality(signal)
	} : null;
}
async function windowsNetworks() {
	return parseWindowsNetworks(await wlan("show", "networks", "mode=bssid"));
}
async function savedWindowsProfiles() {
	const output = await wlan("show", "profiles");
	return new Set(Array.from(output.matchAll(/^\s*(?:All User|Current User|Group Policy) Profile[ \t]*: ?([^\r\n]*)/gim), (match) => match[1]));
}
function isOpen(network) {
	return /^(?:open|none|--|\(none\))$/i.test(network.security) && (!network.encryption || /^none$/i.test(network.encryption));
}
async function scanNetworks() {
	const saved = windows ? await savedWindowsProfiles().catch(() => /* @__PURE__ */ new Set()) : /* @__PURE__ */ new Set();
	const networks = windows ? await windowsNetworks() : await import_wifi.default.scan();
	const strongest = /* @__PURE__ */ new Map();
	for (const network of networks) {
		if (!network.ssid) continue;
		const signal = quality(network.signal ?? network.quality ?? (network.signal_level + 100) * 2);
		if ((strongest.get(network.ssid)?.signal ?? -1) >= signal) continue;
		strongest.set(network.ssid, {
			ssid: network.ssid,
			signal,
			isKnown: saved.has(network.ssid),
			security: isOpen(network) ? "none" : network.security || "unknown"
		});
	}
	return [...strongest.values()].sort((a, b) => b.signal - a.signal || a.ssid.localeCompare(b.ssid));
}
async function currentConnection() {
	if (windows) return parseWindowsConnection(await wlan("show", "interfaces"));
	const [connection] = await import_wifi.default.getCurrentConnections();
	return connection?.ssid ? {
		ssid: connection.ssid,
		signal: quality(connection.quality ?? (connection.signal_level + 100) * 2),
		iface: connection.iface
	} : null;
}
async function getWifiStatus() {
	const connection = await currentConnection();
	return {
		wifiConnected: Boolean(connection),
		activeSsid: connection?.ssid ?? null,
		signalStrength: connection?.signal ?? 0
	};
}
function windowsProfile(network, password) {
	const open = isOpen(network);
	const personal = /personal/i.test(network.security);
	const authentication = open ? "open" : personal && /WPA2/i.test(network.security) ? "WPA2PSK" : personal && /WPA3/i.test(network.security) ? "WPA3SAE" : personal && /WPA-/i.test(network.security) ? "WPAPSK" : null;
	if (!authentication) throw new Error("Set up a profile for this network in Windows Wi-Fi settings first.");
	const hexKey = authentication !== "WPA3SAE" && /^[0-9a-f]{64}$/i.test(password);
	if (!open && !hexKey && (password.length < 8 || password.length > 63)) throw new Error("Enter a Wi-Fi password of 8 to 63 characters.");
	const name = escapeXml(network.ssid);
	const hex = Buffer.from(network.ssid, "utf8").toString("hex").toUpperCase();
	const encryption = open ? "none" : /TKIP/i.test(network.encryption) ? "TKIP" : "AES";
	const key = open ? "" : "<sharedKey><keyType>" + (hexKey ? "networkKey" : "passPhrase") + "</keyType><protected>false</protected><keyMaterial>" + escapeXml(password) + "</keyMaterial></sharedKey>";
	return "<?xml version=\"1.0\" encoding=\"UTF-8\"?><WLANProfile xmlns=\"http://www.microsoft.com/networking/WLAN/profile/v1\"><name>" + name + "</name><SSIDConfig><SSID><hex>" + hex + "</hex></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>manual</connectionMode><MSM><security><authEncryption><authentication>" + authentication + "</authentication><encryption>" + encryption + "</encryption><useOneX>false</useOneX></authEncryption>" + key + "</security></MSM></WLANProfile>";
}
async function connectWindows(ssid, password) {
	if (!(await savedWindowsProfiles().catch(() => /* @__PURE__ */ new Set())).has(ssid) || password) {
		const network = (await windowsNetworks()).find((item) => item.ssid === ssid);
		if (!network) throw new Error("This network is no longer in range. Rescan and try again.");
		const profile = windowsProfile(network, password);
		const directory = await mkdtemp(join(tmpdir(), "stiya-wifi-"));
		const file = join(directory, "profile.xml");
		try {
			await writeFile(file, profile, { mode: 384 });
			await wlan("add", "profile", "filename=" + file, "user=current");
		} catch {
			throw new Error("Windows could not save the Wi-Fi profile.");
		} finally {
			await rm(file, { force: true }).catch(() => {});
			await rmdir(directory).catch(() => {});
		}
	}
	await wlan("connect", "name=" + ssid, "ssid=" + ssid);
}
async function waitForConnection(matches, message) {
	for (let attempt = 0; attempt < 10; attempt++) {
		if (matches(await currentConnection())) return;
		await setTimeout$1(750);
	}
	throw new Error(message);
}
var changingConnection = false;
async function changeConnection(operation, fallback) {
	if (changingConnection) return {
		success: false,
		error: "A Wi-Fi operation is already running."
	};
	changingConnection = true;
	try {
		await operation();
		return { success: true };
	} catch (error) {
		return {
			success: false,
			error: error?.cmd || !error?.message ? fallback : error.message
		};
	} finally {
		changingConnection = false;
	}
}
function connectWifi({ ssid, password } = {}) {
	if (typeof ssid !== "string" || !ssid || Buffer.byteLength(ssid) > 32 || /[\x00-\x1f]/.test(ssid) || typeof password !== "string" || password.length > 128 || /[\x00-\x1f]/.test(password)) return {
		success: false,
		error: "Invalid network name or password."
	};
	return changeConnection(async () => {
		if (windows) await connectWindows(ssid, password);
		else if (linux) {
			const args = [
				"--wait",
				"10",
				"device",
				"wifi",
				"connect",
				ssid
			];
			if (password) args.push("password", password);
			await run("nmcli", args);
		} else await import_wifi.default.connect({
			ssid,
			password
		});
		await waitForConnection((connection) => connection?.ssid === ssid, "Could not join this network. Check the password and try again.");
	}, "Could not join this network. Check the password and try again.");
}
function disconnectWifi() {
	return changeConnection(async () => {
		const connection = await currentConnection();
		if (!connection) return;
		if (windows) await wlan("disconnect");
		else if (linux && connection.iface) await run("nmcli", [
			"device",
			"disconnect",
			connection.iface
		]);
		else throw new Error("Disconnect this network from your system Wi-Fi settings.");
		await waitForConnection((active) => active?.ssid !== connection.ssid, "Wi-Fi is still connected.");
	}, "Could not disconnect from Wi-Fi.");
}
//#endregion
//#region electron/localFiles.js
var exec = promisify(execFile);
var previewLimit = 64 * 1024 * 1024;
var mimeTypes = new Map(Object.entries({
	avif: "image/avif",
	bmp: "image/bmp",
	gif: "image/gif",
	ico: "image/x-icon",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	svg: "image/svg+xml",
	webp: "image/webp",
	flac: "audio/flac",
	m4a: "audio/mp4",
	mp3: "audio/mpeg",
	oga: "audio/ogg",
	opus: "audio/opus",
	wav: "audio/wav",
	mp4: "video/mp4",
	webm: "video/webm",
	txt: "text/plain",
	md: "text/markdown",
	json: "application/json"
}));
var LocalFileError = class extends Error {};
function visibleName(name) {
	return typeof name === "string" && name.length > 0 && !name.startsWith(".") && !/[\/\\\x00-\x1f\x7f]/.test(name);
}
function validateName(name) {
	if (!visibleName(name) || Buffer.byteLength(name) > 255) throw new LocalFileError("Enter a valid name for a visible file or folder.");
}
function idFor(parts) {
	return parts.length ? "home:" + parts.join("/") : "root";
}
function partsFor(id) {
	if (id === "root" || id === null) return [];
	if (typeof id !== "string" || !id.startsWith("home:") || id.length > 8192) throw new LocalFileError("This location is outside Home.");
	const parts = id.slice(5).split("/");
	parts.forEach(validateName);
	return parts;
}
function mimeType(name) {
	return mimeTypes.get(extname(name).slice(1).toLowerCase()) ?? "application/octet-stream";
}
function describe(parts, stat) {
	const name = parts.at(-1);
	const parent = parts.length > 1 ? idFor(parts.slice(0, -1)) : null;
	const common = {
		_id: idFor(parts),
		name,
		owner: "",
		createdAt: stat.birthtime.toISOString(),
		updatedAt: stat.mtime.toISOString()
	};
	if (stat.isDirectory()) return {
		...common,
		parent
	};
	return {
		...common,
		originalName: name,
		mimeType: mimeType(name),
		size: stat.size,
		diskPath: "",
		folder: parent
	};
}
function createLocalFileService({ home, pickFile, pickDestination, trashItem }) {
	async function resolveEntry(id, kind) {
		const parts = partsFor(id);
		const path = join(await realpath(home), ...parts);
		if (await realpath(path) !== path) throw new LocalFileError("Symbolic links are unavailable in Home.");
		const stat = await lstat(path);
		if (kind === "folder" ? !stat.isDirectory() : !stat.isFile()) throw new LocalFileError(kind === "folder" ? "This is not a folder." : "This is not a regular file.");
		return {
			parts,
			path,
			stat
		};
	}
	async function existingEntry(id, kind) {
		const entry = await resolveEntry(id, kind);
		if (!entry.parts.length) throw new LocalFileError("Home cannot be changed.");
		return entry;
	}
	const operations = {
		async list({ id }) {
			const { path, parts } = await resolveEntry(id, "folder");
			const entries = await readdir(path, { withFileTypes: true });
			const folders = [], files = [];
			for (const entry of entries) {
				if (!visibleName(entry.name) || !entry.isDirectory() && !entry.isFile()) continue;
				const item = [...parts, entry.name];
				const stat = await lstat(join(path, entry.name)).catch((error) => {
					if (error.code !== "ENOENT") throw error;
					return null;
				});
				if (stat?.isDirectory()) folders.push(describe(item, stat));
				if (stat?.isFile()) files.push(describe(item, stat));
			}
			const byName = (left, right) => left.name.localeCompare(right.name, void 0, { numeric: true });
			return {
				folders: folders.sort(byName),
				files: files.sort(byName)
			};
		},
		async create({ parent, name }) {
			validateName(name);
			const folder = await resolveEntry(parent, "folder");
			const path = join(folder.path, name);
			await mkdir(path);
			return describe([...folder.parts, name], await lstat(path));
		},
		async rename({ id, kind, name }) {
			validateName(name);
			const entry = await existingEntry(id, kind);
			if (name === entry.parts.at(-1)) return describe(entry.parts, entry.stat);
			const parent = await resolveEntry(idFor(entry.parts.slice(0, -1)), "folder");
			const target = join(parent.path, name);
			if (await lstat(target).then(() => true, (error) => {
				if (error.code !== "ENOENT") throw error;
				return false;
			})) throw new LocalFileError("A file or folder with that name already exists.");
			await exec("/usr/bin/mv", [
				"--no-clobber",
				"--no-target-directory",
				"--",
				entry.path,
				target
			], { timeout: 5e3 });
			if (await lstat(entry.path).then(() => true, (error) => {
				if (error.code !== "ENOENT") throw error;
				return false;
			})) throw new LocalFileError("A file or folder with that name already exists.");
			return describe([...parent.parts, name], await lstat(target));
		},
		async trash({ id, kind }) {
			await trashItem((await existingEntry(id, kind)).path);
			return null;
		},
		async read({ id }) {
			const entry = await existingEntry(id, "file");
			const file = await open(entry.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
			try {
				const stat = await file.stat();
				if (!stat.isFile()) throw new LocalFileError("This is not a regular file.");
				if (stat.size > previewLimit) throw new LocalFileError("This file is too large to preview. Use Save a Copy.");
				const buffer = Buffer.alloc(stat.size);
				let offset = 0;
				while (offset < buffer.length) {
					const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
					if (!bytesRead) break;
					offset += bytesRead;
				}
				return {
					bytes: new Uint8Array(buffer.buffer, buffer.byteOffset, offset),
					mimeType: mimeType(entry.parts.at(-1))
				};
			} finally {
				await file.close();
			}
		},
		async import({ folder }, event) {
			const from = await pickFile(event);
			if (!from) return null;
			const name = basename(from);
			validateName(name);
			if (!(await lstat(from)).isFile()) throw new LocalFileError("Choose a regular file to import.");
			const into = await resolveEntry(folder, "folder");
			const destination = join(into.path, name);
			await copyFile(from, destination, constants.COPYFILE_EXCL);
			return describe([...into.parts, name], await lstat(destination));
		},
		async saveCopy({ id }, event) {
			const destination = await pickDestination(event, (await existingEntry(id, "file")).parts.at(-1));
			if (!destination) return false;
			await copyFile((await existingEntry(id, "file")).path, destination, constants.COPYFILE_EXCL);
			return true;
		}
	};
	return async function operate(command, args, event) {
		try {
			if (!Object.hasOwn(operations, command) || !args || typeof args !== "object") throw new LocalFileError("Unsupported file operation.");
			if ((command === "rename" || command === "trash") && args.kind !== "file" && args.kind !== "folder") throw new LocalFileError("Unsupported file type.");
			return {
				success: true,
				data: await operations[command](args, event),
				error: null
			};
		} catch (error) {
			let message = "The filesystem could not complete this operation.";
			if (error instanceof LocalFileError) message = error.message;
			else if (error.code === "ENOENT") message = "This file or folder no longer exists.";
			else if (error.code === "EEXIST") message = "A file or folder with that name already exists.";
			else if (error.code === "EACCES" || error.code === "EPERM") message = "Linux denied access to this location.";
			else if (error.code === "ENOSPC") message = "This drive has no free space.";
			else if (command === "trash") message = "This item could not be moved to Trash.";
			return {
				success: false,
				data: null,
				error: message
			};
		}
	};
}
//#endregion
//#region electron/rss.js
function fetchRssFeed(createRequest, feedUrl, timeoutMs = 8e3) {
	let url;
	try {
		url = new URL(feedUrl);
	} catch {
		return Promise.reject(/* @__PURE__ */ new Error("Invalid RSS feed address."));
	}
	if (url.protocol !== "https:" || url.username || url.password) return Promise.reject(/* @__PURE__ */ new Error("RSS feeds must use an HTTPS address without credentials."));
	return new Promise((resolve, reject) => {
		const request = createRequest(url.href);
		const chunks = [];
		let bytes = 0;
		let settled = false;
		const finish = (error, text) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (error) reject(error);
			else resolve(text);
		};
		const timer = setTimeout(() => {
			finish(/* @__PURE__ */ new Error("The news feed request timed out. Please try again."));
			request.abort();
		}, timeoutMs);
		request.setHeader("Accept", "application/rss+xml, application/atom+xml, application/xml, text/xml");
		request.on("response", (response) => {
			if (response.statusCode < 200 || response.statusCode >= 300) {
				finish(/* @__PURE__ */ new Error(`The news feed returned HTTP ${response.statusCode}. Please try again later.`));
				request.abort();
				return;
			}
			response.on("data", (chunk) => {
				if (settled) return;
				const buffer = Buffer.from(chunk);
				bytes += buffer.length;
				if (bytes > 2 * 1024 * 1024) {
					finish(/* @__PURE__ */ new Error("The news feed response is too large."));
					request.abort();
					return;
				}
				chunks.push(buffer);
			});
			response.on("end", () => finish(null, Buffer.concat(chunks).toString("utf8")));
			response.on("error", () => finish(/* @__PURE__ */ new Error("The news feed response was interrupted.")));
			response.on("aborted", () => finish(/* @__PURE__ */ new Error("The news feed response was interrupted.")));
		});
		request.on("error", () => finish(/* @__PURE__ */ new Error("Could not connect to the news feed. Check your connection and try again.")));
		request.end();
	});
}
//#endregion
//#region electron/linkRouting.js
function webLink(address) {
	try {
		const url = new URL(address);
		return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password ? url.href : null;
	} catch {
		return null;
	}
}
function routeWindowOpens(source, openUrl) {
	source.setWindowOpenHandler(({ url }) => {
		const address = webLink(url);
		if (address) openUrl(address);
		return { action: "deny" };
	});
}
//#endregion
//#region electron/main.js
var browserPartition = "persist:webcontent";
var browserHosts = /* @__PURE__ */ new WeakSet();
var browserSessions = /* @__PURE__ */ new Map();
var browserDownloads = /* @__PURE__ */ new WeakMap();
var nextDownload = 0;
var __dirname = dirname(fileURLToPath(import.meta.url));
var liveSession = process.platform === "linux" && process.env.STIYA_LIVE_SESSION === "1";
function getEthernetStatus() {
	const interfaces = os.networkInterfaces();
	for (const [name, netInterface] of Object.entries(interfaces)) {
		if (!netInterface) continue;
		if (netInterface.some((int) => int.internal)) continue;
		const lowerName = name.toLowerCase();
		if (lowerName.includes("eth") || lowerName.includes("en") || lowerName.includes("ethernet")) {
			if (netInterface.some((int) => int.address && !int.internal)) return true;
		}
	}
	return false;
}
function browserShortcut(input) {
	if (input.isComposing) return;
	const key = input.key.toLowerCase();
	if (input.control || input.meta) {
		if (input.alt) return;
		if (key === "tab" || key === "pageup" || key === "pagedown") return input.shift || key === "pageup" ? "previous" : "next";
		if (key === "t") return input.shift ? "reopen" : "new";
		if (input.shift && key === "delete") return "siteData";
		if (input.shift && key === "o") return "bookmarks";
		if (key === "n") return input.shift ? "privateWindow" : "window";
		if (key === "+" || key === "=") return "zoomIn";
		if (input.shift) return;
		if (key === "j") return "downloads";
		if (key === "f") return "find";
		if (key === "p") return "print";
		if (key === "-") return "zoomOut";
		if (key === "0") return "zoomReset";
		if (key === "d") return "bookmark";
		if (key === "h") return "history";
		if (key === "w") return "close";
		if (key === "l") return "address";
		if (key === "r") return "reload";
	}
	if (input.alt && key === "arrowleft") return "back";
	if (input.alt && key === "arrowright") return "forward";
	if (key === "f5") return "reload";
}
function browserPageAllowed(address) {
	if (address === "about:blank") return true;
	try {
		const url = new URL(address);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
}
function setupDownloads(browserSession, notifyDesktop) {
	if (browserDownloads.has(browserSession)) return;
	const downloads = [];
	browserDownloads.set(browserSession, downloads);
	browserSession.on("will-download", (_event, item, source) => {
		const download = {
			id: ++nextDownload,
			name: item.getFilename(),
			received: 0,
			total: item.getTotalBytes(),
			state: "progressing"
		};
		downloads.unshift(download);
		if (downloads.length > 100) downloads.pop();
		const update = (state) => {
			download.received = item.getReceivedBytes();
			download.total = item.getTotalBytes();
			download.state = item.isPaused() && state === "progressing" ? "paused" : state;
		};
		const host = notifyDesktop ? source?.hostWebContents : void 0;
		item.on("updated", (_event, state) => update(state));
		item.once("done", (_event, state) => {
			update(state);
			if ((state === "completed" || state === "interrupted") && host && browserHosts.has(host) && !host.isDestroyed()) host.send("stiya-browser:download-finished", {
				id: download.id,
				name: download.name,
				state
			});
		});
	});
}
function setupBrowserGuests(contents) {
	browserHosts.add(contents);
	routeWindowOpens(contents, (url) => contents.send("stiya-browser:open-url", url));
	contents.on("will-navigate", (event, address) => {
		const url = webLink(typeof address === "string" ? address : event.url);
		if (!url) return;
		const current = new URL(contents.getURL());
		if (current.protocol !== "file:" && current.origin === new URL(url).origin) return;
		event.preventDefault();
		contents.send("stiya-browser:open-url", url);
	});
	contents.on("will-attach-webview", (event, preferences, params) => {
		if (params.partition !== browserPartition && !/^stiya-private-[a-z0-9]{10,}$/i.test(params.partition)) return;
		if (!browserPageAllowed(params.src)) {
			event.preventDefault();
			return;
		}
		const browserSession = session.fromPartition(params.partition);
		browserSessions.set(params.partition, browserSession);
		setupDownloads(browserSession, params.partition === browserPartition);
		delete preferences.preload;
		Object.assign(preferences, {
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
			nodeIntegrationInSubFrames: false,
			webSecurity: true
		});
	});
	contents.on("did-attach-webview", (_event, guest) => {
		const browserGuest = browserDownloads.has(guest.session);
		routeWindowOpens(guest, (url) => {
			if (browserGuest) contents.send("stiya-browser:guest-action", guest.id, { url });
			else contents.send("stiya-browser:open-url", url);
		});
		if (!browserGuest) return;
		const limitNavigation = (event) => {
			if (event.isMainFrame && !browserPageAllowed(event.url)) event.preventDefault();
		};
		guest.on("will-navigate", limitNavigation);
		guest.on("will-redirect", limitNavigation);
		guest.on("before-input-event", (event, input) => {
			const command = browserShortcut(input);
			if (!command) return;
			event.preventDefault();
			if (input.type === "keyDown" && !input.isAutoRepeat) contents.send("stiya-browser:guest-action", guest.id, { command });
		});
	});
}
function createWindow() {
	const bundledPreload = join$1(__dirname, "preload.mjs");
	const preloadPath = fs.existsSync(bundledPreload) ? bundledPreload : join$1(__dirname, "preload.js");
	const win = new BrowserWindow({
		width: 1200,
		height: 800,
		webPreferences: {
			devTools: !liveSession,
			webviewTag: true,
			contextIsolation: true,
			sandbox: true,
			nodeIntegration: false,
			nodeIntegrationInWorker: false,
			backgroundThrottling: true,
			preload: preloadPath
		}
	});
	setupBrowserGuests(win.webContents);
	win.maximize();
	const devServerUrl = process.env.VITE_DEV_SERVER_URL;
	(!app.isPackaged && devServerUrl ? win.loadURL(devServerUrl) : win.loadFile(join$1(__dirname, "../dist/index.html"))).catch((error) => console.error("Failed to load StiyaOS:", error));
	if (liveSession || !app.isPackaged) win.removeMenu();
	if (!app.isPackaged && devServerUrl) win.webContents.openDevTools({ mode: "detach" });
}
function requireDesktopFrame(event) {
	if (!browserHosts.has(event.sender) || event.senderFrame !== event.sender.mainFrame) throw new Error("This feature is only available in the Stiya desktop.");
	const frameUrl = new URL(event.senderFrame.url);
	const devUrl = process.env.VITE_DEV_SERVER_URL;
	const expectedDesktopFile = new URL("data:text/html;base64,PCFkb2N0eXBlIGh0bWw+CjxodG1sIGxhbmc9ImVuIj4KICA8aGVhZD4KICAgIDxtZXRhIGNoYXJzZXQ9IlVURi04IiAvPgogICAgPGxpbmsgcmVsPSJpY29uIiB0eXBlPSJpbWFnZS9zdmcreG1sIiBocmVmPSIuL2Zhdmljb24uc3ZnIiAvPgogICAgPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLjAiIC8+CiAgICA8dGl0bGU+U3RpeWFPUyAtIERldmVsb3BlZCBieSBIYXJzaCBLdW1hciBTaW5naCAoUnlvSGFyc2gpPC90aXRsZT4KICAgIDxzY3JpcHQgdHlwZT0ibW9kdWxlIiBjcm9zc29yaWdpbiBzcmM9Ii4vYXNzZXRzL2luZGV4LWZLNUdWNnNpLmpzIj48L3NjcmlwdD4KICAgIDxsaW5rIHJlbD0ic3R5bGVzaGVldCIgY3Jvc3NvcmlnaW4gaHJlZj0iLi9hc3NldHMvaW5kZXgtQ1lBNzV4RG8uY3NzIj4KICA8L2hlYWQ+CiAgPGJvZHk+CiAgICA8ZGl2IGlkPSJyb290Ij48L2Rpdj4KICA8L2JvZHk+CjwvaHRtbD4K", "" + import.meta.url);
	if (!(frameUrl.protocol === "file:" ? fileURLToPath(frameUrl) === fileURLToPath(expectedDesktopFile) : devUrl && frameUrl.origin === new URL(devUrl).origin)) throw new Error("Invalid desktop request.");
}
function browserSessionFor(event) {
	requireDesktopFrame(event);
	return session.fromPartition(browserPartition);
}
if (process.platform === "linux") {
	ipcMain.handle("stiya-bluetooth:action", (event, action, address) => {
		requireDesktopFrame(event);
		return bluetoothAction(action, address);
	});
	ipcMain.handle("stiya-linux:setting", (event, action) => {
		requireDesktopFrame(event);
		return linuxSetting(action);
	});
	const localFiles = createLocalFileService({
		home: app.getPath("home"),
		pickFile: async (event) => {
			const owner = BrowserWindow.fromWebContents(event.sender);
			const options = { properties: ["openFile"] };
			const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
			return result.canceled ? null : result.filePaths[0];
		},
		pickDestination: async (event, name) => {
			const owner = BrowserWindow.fromWebContents(event.sender);
			const options = {
				title: "Save a copy",
				defaultPath: join$1(app.getPath("downloads"), name)
			};
			const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
			return result.canceled ? null : result.filePath;
		},
		trashItem: (path) => shell.trashItem(path)
	});
	ipcMain.handle("stiya-files:operate", (event, command, args) => {
		requireDesktopFrame(event);
		return localFiles(command, args, event);
	});
}
ipcMain.handle("stiya-browser:downloads", (event, partition) => {
	browserSessionFor(event);
	const browserSession = browserSessions.get(partition);
	return browserSession ? browserDownloads.get(browserSession) ?? [] : [];
});
ipcMain.handle("stiya-browser:dispose-private", async (event, partition) => {
	browserSessionFor(event);
	if (typeof partition !== "string" || !/^stiya-private-[a-z0-9]+$/i.test(partition)) throw new Error("Invalid private session.");
	const privateSession = browserSessions.get(partition);
	if (!privateSession) return;
	browserSessions.delete(partition);
	await privateSession.closeAllConnections();
	await privateSession.clearData();
});
ipcMain.handle("stiya-browser:save-pdf", async (event, id) => {
	browserSessionFor(event);
	const guest = Number.isSafeInteger(id) ? webContents.fromId(id) : null;
	if (!guest || guest.hostWebContents !== event.sender || !browserDownloads.has(guest.session)) throw new Error("Invalid browser tab.");
	const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
		title: "Save page as PDF",
		defaultPath: "page.pdf",
		filters: [{
			name: "PDF",
			extensions: ["pdf"]
		}]
	});
	if (result.canceled || !result.filePath) return false;
	const pdf = await guest.printToPDF({ printBackground: true });
	await fs.promises.writeFile(result.filePath, pdf);
	return true;
});
ipcMain.handle("stiya-browser:cookie-sites", async (event) => {
	const cookies = await browserSessionFor(event).cookies.get({});
	const sites = /* @__PURE__ */ new Map();
	for (const cookie of cookies) {
		const domain = cookie.domain?.replace(/^\./, "");
		if (domain) sites.set(domain, (sites.get(domain) ?? 0) + 1);
	}
	return [...sites].sort(([a], [b]) => a.localeCompare(b)).map(([domain, count]) => ({
		domain,
		count
	}));
});
ipcMain.handle("stiya-browser:clear-data", async (event, request) => {
	const browserSession = browserSessionFor(event);
	if (request?.kind === "cache") {
		await browserSession.clearData({ dataTypes: ["cache"] });
		return;
	}
	const dataTypes = [
		"cookies",
		"backgroundFetch",
		"fileSystems",
		"indexedDB",
		"localStorage",
		"serviceWorkers",
		"webSQL"
	];
	if (request?.kind === "allSites") await browserSession.clearData({ dataTypes });
	else if (request?.kind === "site" && typeof request.origin === "string" && browserPageAllowed(request.origin) && new URL(request.origin).origin === request.origin && request.origin !== "about:blank") await browserSession.clearData({
		dataTypes: [...dataTypes, "cache"],
		origins: [request.origin],
		originMatchingMode: "origin-in-all-contexts"
	});
	else throw new Error("Invalid browser data request.");
	await browserSession.cookies.flushStore();
});
ipcMain.handle("wifi:scan", async (event) => {
	requireDesktopFrame(event);
	try {
		return await scanNetworks();
	} catch (error) {
		throw new Error(error?.cmd ? "Failed to scan for Wi-Fi networks." : error.message);
	}
});
ipcMain.handle("wifi:connect", (event, credentials) => {
	requireDesktopFrame(event);
	return connectWifi(credentials);
});
ipcMain.handle("wifi:disconnect", (event) => {
	requireDesktopFrame(event);
	return disconnectWifi();
});
ipcMain.handle("network:status", async (event) => {
	requireDesktopFrame(event);
	const status = await getWifiStatus().catch(() => ({
		wifiConnected: false,
		activeSsid: null,
		signalStrength: 0
	}));
	return {
		ethernetConnected: getEthernetStatus(),
		...status
	};
});
ipcMain.handle("fetch-rss", (event, feedUrl) => {
	requireDesktopFrame(event);
	return fetchRssFeed((url) => net.request(url), feedUrl);
});
app.whenReady().then(() => {
	createWindow();
	if (liveSession) return;
	globalShortcut.register("F11", () => {
		const win = BrowserWindow.getFocusedWindow();
		if (win) win.setFullScreen(!win.isFullScreen());
	});
	globalShortcut.register("F12", () => {
		const win = BrowserWindow.getFocusedWindow();
		if (win) win.webContents.toggleDevTools();
	});
});
app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		globalShortcut.unregisterAll();
		app.quit();
	}
});
app.on("will-quit", () => globalShortcut.unregisterAll());
//#endregion
export {};
