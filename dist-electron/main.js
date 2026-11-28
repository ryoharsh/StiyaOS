import { createRequire as e } from "node:module";
import * as t from "os";
import n from "fs";
import { execFile as r, spawn as i } from "node:child_process";
import { promisify as a } from "node:util";
import { copyFile as o, lstat as s, mkdir as c, mkdtemp as l, open as u, readdir as d, realpath as f, rm as p, rmdir as m, writeFile as h } from "node:fs/promises";
import { tmpdir as g } from "node:os";
import { basename as _, extname as v, join as y } from "node:path";
import { setTimeout as b } from "node:timers/promises";
import { dirname as ee, join as x } from "path";
import { constants as S } from "node:fs";
import { BrowserWindow as C, app as w, dialog as T, globalShortcut as E, ipcMain as D, net as te, session as ne, shell as re, webContents as ie } from "electron";
import { fileURLToPath as ae } from "url";
//#region \0rolldown/runtime.js
var oe = Object.create, se = Object.defineProperty, ce = Object.getOwnPropertyDescriptor, le = Object.getOwnPropertyNames, ue = Object.getPrototypeOf, de = Object.prototype.hasOwnProperty, O = (e, t) => () => (t || (e((t = { exports: {} }).exports, t), e = null), t.exports), fe = (e, t, n, r) => {
	if (t && typeof t == "object" || typeof t == "function") for (var i = le(t), a = 0, o = i.length, s; a < o; a++) s = i[a], !de.call(e, s) && s !== n && se(e, s, {
		get: ((e) => t[e]).bind(null, s),
		enumerable: !(r = ce(t, s)) || r.enumerable
	});
	return e;
}, pe = (e, t, n) => (n = e == null ? {} : oe(ue(e)), fe(t || !e || !e.__esModule ? se(n, "default", {
	value: e,
	enumerable: !0
}) : n, e)), k = /* @__PURE__ */ e(import.meta.url), A = a(r), me = !1;
async function j() {
	let { stdout: e } = await A("/usr/sbin/rfkill", [
		"--json",
		"--output",
		"SOFT,HARD"
	], {
		env: {
			...process.env,
			LC_ALL: "C"
		},
		timeout: 4e3
	}), t = e.trim() ? JSON.parse(e).rfkilldevices ?? [] : [];
	return {
		available: t.length > 0,
		flight: t.length > 0 && t.every((e) => e.soft === "blocked")
	};
}
var he = new Map([
	["connections", ["/usr/bin/foot", "/usr/bin/nmtui"]],
	["bluetooth", ["/usr/bin/blueman-manager"]],
	["display", ["/usr/bin/wdisplays"]],
	["processes", ["/usr/bin/xfce4-taskmanager"]]
]);
async function ge(e) {
	if (e === "shutdown" || e === "restart") {
		await A("/usr/bin/busctl", [
			"--system",
			"--timeout=10s",
			"call",
			"org.freedesktop.login1",
			"/org/freedesktop/login1",
			"org.freedesktop.login1.Manager",
			e === "shutdown" ? "PowerOff" : "Reboot",
			"b",
			"false"
		], { timeout: 12e3 });
		return;
	}
	if (e === "radios") return j();
	if (e === "flight-on" || e === "flight-off") {
		if (me) throw Error("A radio change is already in progress.");
		me = !0;
		try {
			if (!(await j()).available) throw Error("No wireless radio detected.");
			let t = e === "flight-on";
			try {
				await A("/usr/sbin/rfkill", [t ? "block" : "unblock", "all"], { timeout: 4e3 });
			} catch {
				throw Error("Linux could not change the wireless radios. Check that this is the active desktop session.");
			}
			let n = await j();
			if (!n.available || n.flight !== t) throw Error("The wireless radios did not reach the requested state.");
			return n;
		} finally {
			me = !1;
		}
	}
	let t = he.get(e);
	if (!t) throw Error("Unknown Linux setting");
	e === "bluetooth" && process.env.WAYLAND_DISPLAY && await A("/usr/bin/dbus-update-activation-environment", ["--systemd", "WAYLAND_DISPLAY"]), await new Promise((e, n) => {
		let r = i(t[0], t.slice(1), { stdio: "ignore" });
		r.once("error", n), r.once("exit", (t) => t === 0 ? e() : n(/* @__PURE__ */ Error("Linux utility exited with status " + t)));
	});
}
//#endregion
//#region electron/bluetooth.js
var _e = a(r), M;
async function N(e, t = 8) {
	let { stdout: n } = await _e("/usr/bin/bluetoothctl", [
		"--timeout",
		String(t),
		...e
	], {
		timeout: (t + 2) * 1e3,
		env: {
			...process.env,
			LC_ALL: "C"
		}
	});
	return n;
}
function P(e) {
	return Array.from(e.matchAll(/^Device ([0-9a-f:]{17})(?: (.*))?$/gim), ([, e, t]) => [e.toUpperCase(), t || e]);
}
async function F() {
	let e = await N(["show"]).catch((e) => {
		if (/No default controller/i.test(e.stdout ?? "")) return "";
		throw e;
	});
	if (!/^Controller /m.test(e)) return {
		adapter: "missing",
		devices: []
	};
	if (!/^[ \t]*Powered: yes\s*$/m.test(e)) return {
		adapter: "off",
		devices: []
	};
	let [t, n, r] = await Promise.all([
		N(["devices"]),
		N(["devices", "Paired"]),
		N(["devices", "Connected"])
	]), i = new Map([
		...P(t),
		...P(n),
		...P(r)
	]), a = new Map(P(n)), o = new Map(P(r));
	return {
		adapter: "on",
		devices: [...i].map(([e, t]) => ({
			address: e,
			name: t,
			paired: a.has(e),
			connected: o.has(e)
		}))
	};
}
async function ve(e, t) {
	if (e === "status") return F();
	if (e === "power-on") return await N(["power", "on"]), F();
	if (e === "scan") {
		let e = await F();
		return e.adapter === "on" ? (M ??= N(["scan", "on"], 8).catch((e) => {
			if (!/Discovery started|InProgress/i.test(e.stdout ?? "")) throw e;
		}).finally(() => {
			M = void 0;
		}), await M, F()) : e;
	}
	if (e !== "connect" && e !== "disconnect") throw Error("Unknown Bluetooth action");
	if (typeof t != "string" || !/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(t)) throw Error("Invalid Bluetooth device");
	let n = (await F()).devices.find((e) => e.address === t);
	if (!n) throw Error("Device is unavailable. Rescan and try again.");
	if (e === "connect" && !n.paired && !n.connected) {
		await N(["pair", t], 28);
		let e = await F();
		if (e.devices.some((e) => e.address === t && e.connected)) return e;
	}
	return await N([e, t], 20), F();
}
//#endregion
//#region node_modules/node-wifi/src/env.js
var I = /* @__PURE__ */ O(((e, t) => {
	t.exports = Object.assign(process.env, {
		LANG: "en_US.UTF-8",
		LC_ALL: "en_US.UTF-8",
		LC_MESSAGES: "en_US.UTF-8"
	});
})), ye = /* @__PURE__ */ O(((e) => {
	var t = {}, n = 2412;
	for (let e = 1; e < 15; e++) t[e] = n.toString(), n += 5;
	n = 5180;
	for (let e = 36; e <= 64; e += 2) t[e] = n.toString(), n += 10;
	n = 5500;
	for (let e = 100; e <= 144; e += 2) t[e] = n.toString(), n += 10;
	n = 5745;
	for (let e = 149; e <= 161; e += 2) t[e] = n.toString(), n += 10;
	n = 5825;
	for (let e = 165; e <= 173; e += 4) t[e] = n.toString(), n += 20;
	function r(e) {
		return t[parseInt(e)];
	}
	function i(e) {
		return parseFloat(e) / 2 - 100;
	}
	function a(e) {
		return 2 * (parseFloat(e) + 100);
	}
	e.frequencyFromChannel = r, e.dBFromQuality = i, e.qualityFromDB = a;
})), be = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = ye(), i = I();
	function a(e, t) {
		try {
			n("netsh", [
				"wlan",
				"show",
				"networks",
				"mode=Bssid"
			], { env: i }, (e, n) => {
				if (e) {
					t && t(e);
					return;
				}
				n = n.toString("utf8").split("\r").join("").split("\n").slice(4, n.length);
				let r = -1, i = 0, a, s = [], c, l = [], u;
				for (u = 0; u < n.length; u++) n[u] === "" && (r++, a = n.slice(i, u), s.push(a), i = u + 1);
				for (u = 0; u < r; u++) s[u] && s[u].length > 0 && (c = o(s[u]), l.push(c));
				t && t(null, l);
			});
		} catch (e) {
			t && t(e);
		}
	}
	function o(e) {
		let t = {};
		return t.mac = e[4] ? e[4].match(/.*?:\s(.*)/)[1] : "", t.bssid = t.mac, t.ssid = e[0] ? e[0].match(/.*?:\s(.*)/)[1] : "", t.channel = e[7] ? parseInt(e[7].match(/.*?:\s(.*)/)[1]) : -1, t.frequency = t.channel ? parseInt(r.frequencyFromChannel(t.channel)) : 0, t.signal_level = e[5] ? r.dBFromQuality(e[5].match(/.*?:\s(.*)/)[1]) : Number.MIN_VALUE, t.quality = e[5] ? parseFloat(e[5].match(/.*?:\s(.*)/)[1]) : 0, t.security = e[2] ? e[2].match(/.*?:\s(.*)/)[1] : "", t.security_flags = e[3] ? e[3].match(/.*?:\s(.*)/)[1] : "", t.mode = "Unknown", t;
	}
	t.exports = (e) => (t) => {
		if (t) a(e, t);
		else return new Promise((t, n) => {
			a(e, (e, r) => {
				e ? n(e) : t(r);
			});
		});
	};
})), xe = /* @__PURE__ */ O(((e, t) => {
	var n = k("fs"), r = k("child_process").execFile, i = I(), a = be(), o = k("path"), s = k("os"), c = o.join(s.tmpdir(), "nodeWifiConnect.xml");
	function l(e, t) {
		return new Promise((n, a) => {
			r(e, t, {
				env: i,
				shell: !0
			}, (e, t, r) => {
				e ? (e.stdout = t, e.stderr = r, a(e)) : n(t);
			});
		});
	}
	function u(e, t, o) {
		a(e)().then((e) => {
			let r = e.find((e) => e.ssid === t.ssid);
			if (r === void 0) throw "SSID not found";
			n.writeFileSync(c, f(r, t.password));
		}).then(() => l("netsh", [
			"wlan",
			"add",
			"profile",
			`filename=${c}`
		])).then(() => {
			let n = [
				"wlan",
				"connect",
				`ssid="${t.ssid}"`,
				`name="${t.ssid}"`
			];
			return e.iface && n.push(`interface="${e.iface}"`), l("netsh", n);
		}).then(() => l(`del ${c}`)).then(() => {
			o && o();
		}).catch((e) => {
			r("netsh", [
				"wlan",
				"delete",
				`profile "${t.ssid}"`
			], { env: i }, () => {
				o && o(e);
			});
		});
	}
	function d(e) {
		let t, n, r, i = "";
		for (t = n = 0, r = e.length - 1; r >= 0 ? n <= r : n >= r; t = r >= 0 ? ++n : --n) i += e.charCodeAt(t).toString(16);
		return i;
	}
	function f(e, t) {
		let n = `<?xml version="1.0"?> <WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1"> <name>${e.ssid}</name> <SSIDConfig> <SSID> <hex>${d(e.ssid)}</hex> <name>${e.ssid}</name> </SSID> </SSIDConfig>`;
		return e.security.includes("WPA2") ? n += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>WPA2PSK</authentication> <encryption>AES</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>passPhrase</keyType> <protected>false</protected> <keyMaterial>${t}</keyMaterial> </sharedKey> </security> </MSM>` : e.security.includes("WPA") ? n += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>WPAPSK</authentication> <encryption>TKIP</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>passPhrase</keyType> <protected>false</protected> <keyMaterial>${t}</keyMaterial> </sharedKey> </security> </MSM>` : e.security_flags.includes("WEP") ? n += `<connectionType>ESS</connectionType> <connectionMode>auto</connectionMode> <autoSwitch>true</autoSwitch> <MSM> <security> <authEncryption> <authentication>open</authentication> <encryption>WEP</encryption> <useOneX>false</useOneX> </authEncryption> <sharedKey> <keyType>networkKey</keyType> <protected>false</protected> <keyMaterial>${t}</keyMaterial> </sharedKey> </security> </MSM>` : n += "<connectionType>ESS</connectionType> <connectionMode>manual</connectionMode> <MSM> <security> <authEncryption> <authentication>open</authentication> <encryption>none</encryption> <useOneX>false</useOneX> </authEncryption> </security> </MSM>", n += "</WLANProfile>", n;
	}
	t.exports = (e) => (t, n) => {
		if (n) u(e, t, n);
		else return new Promise((n, r) => {
			u(e, t, (e) => {
				e ? r(e) : n();
			});
		});
	};
})), Se = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = I();
	function i(e, t) {
		let i = ["wlan", "disconnect"];
		e.iface && i.push(`interface="${e.iface}"`), n("netsh", i, { env: r }, (e) => {
			t && t(e);
		});
	}
	t.exports = (e) => (t) => {
		if (t) i(e, t);
		else return new Promise((t, n) => {
			i(e, (e) => {
				e ? n(e) : t();
			});
		});
	};
})), Ce = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = I(), i = ye();
	function a(e) {
		let t = e.split("\r\n"), n = [], r = 3;
		for (; t.length > r + 18;) {
			let e = {}, a = [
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
			for (let n = 0; n < a.length; n++) {
				let i = t[r + n];
				e[a[n]] = i.match(/.*: (.*)/)[1];
			}
			n.push({
				iface: e.name,
				ssid: e.ssid,
				bssid: e.bssid,
				mac: e.bssid,
				mode: e.mode,
				channel: parseInt(e.channel),
				frequency: parseInt(i.frequencyFromChannel(parseInt(e.channel))),
				signal_level: i.dBFromQuality(e.signal),
				quality: parseFloat(e.signal),
				security: e.authentication,
				security_flags: e.encryption
			}), r += 18;
		}
		return n;
	}
	function o(e, t) {
		n("netsh", [
			"wlan",
			"show",
			"interfaces"
		], { env: r }, (n, r) => {
			if (n) t && t(n);
			else try {
				let n = a(r, e);
				t && t(null, n);
			} catch (e) {
				t && t(e);
			}
		});
	}
	t.exports = (e) => (t) => {
		if (t) o(e, t);
		else return new Promise((t, n) => {
			o(e, (e, r) => {
				e ? n(e) : t(r);
			});
		});
	};
})), we = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = I();
	function i(e, t, i) {
		let a = [];
		a.push("-w"), a.push("10"), a.push("device"), a.push("wifi"), a.push("connect"), a.push(t.ssid), a.push("password"), a.push(t.password), e.iface && (a.push("ifname"), a.push(e.iface)), n("nmcli", a, { env: r }, (e, t) => {
			t.includes("Error: ") && (e = Error(t.replace("Error: ", ""))), i && i(e);
		});
	}
	t.exports = (e) => (t, n) => {
		if (n) i(e, t, n);
		else return new Promise((n, r) => {
			i(e, t, (e) => {
				e ? r(e) : n();
			});
		});
	};
})), Te = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = I();
	function i(e, t) {
		let i = [];
		i.push("device"), i.push("disconnect"), e.iface && i.push(e.iface), n("nmcli", i, { env: r }, (e) => {
			t && t(e);
		});
	}
	t.exports = (e) => (t) => {
		if (t) i(e, t);
		else return new Promise((t, n) => {
			i(e, (e) => {
				e ? n(e) : t();
			});
		});
	};
})), Ee = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = I();
	function i(e, t, i) {
		let a = [];
		a.push("connection"), a.push("delete"), a.push("id"), a.push(t.ssid), n("nmcli", a, r, (e) => {
			i && i(e);
		});
	}
	t.exports = (e) => (t, n) => {
		if (n) i(e, t, n);
		else return new Promise((n, r) => {
			i(e, t, (e) => {
				e ? r(e) : n();
			});
		});
	};
})), De = /* @__PURE__ */ O(((e, t) => {
	var n = k("child_process").execFile, r = ye(), i = I();
	function a(e, t) {
		let a = [];
		a.push("--terse"), a.push("--fields"), a.push("active,ssid,bssid,mode,chan,freq,signal,security,wpa-flags,rsn-flags,device"), a.push("device"), a.push("wifi"), e.iface && (a.push("list"), a.push("ifname"), a.push(e.iface)), n("nmcli", a, { env: i }, (e, n) => {
			if (e) {
				t && t(e);
				return;
			}
			let i = n.split("\n"), a = [];
			for (let e = 0; e < i.length; e++) if (i[e] != "") {
				let t = i[e].replace(/\\:/g, "&&").split(":");
				t[0] == "yes" && a.push({
					iface: t[10].replace(/&&/g, ":"),
					ssid: t[1].replace(/&&/g, ":"),
					bssid: t[2].replace(/&&/g, ":"),
					mac: t[2].replace(/&&/g, ":"),
					mode: t[3].replace(/&&/g, ":"),
					channel: parseInt(t[4].replace(/&&/g, ":")),
					frequency: parseInt(t[5].replace(/&&/g, ":")),
					signal_level: r.dBFromQuality(t[6].replace(/&&/g, ":")),
					quality: parseFloat(t[6].replace(/&&/g, ":")),
					security: t[7].replace(/&&/g, ":"),
					security_flags: {
						wpa: t[8].replace(/&&/g, ":"),
						rsn: t[9].replace(/&&/g, ":")
					}
				});
			}
			t && t(null, a);
		});
	}
	t.exports = (e) => (t) => {
		if (t) a(e, t);
		else return new Promise((t, n) => {
			a(e, (e, r) => {
				e ? n(e) : t(r);
			});
		});
	};
})), L = /* @__PURE__ */ O(((e, t) => {
	var { execFile: n } = k("child_process"), r = I();
	t.exports = ({ cmd: e, args: t }) => new Promise((i, a) => {
		n(e, t, { env: r }, (e, t) => {
			e ? a(e) : i(t);
		});
	});
})), R = /* @__PURE__ */ O(((e, t) => {
	var n = (e) => {
		let t = e.length - 1;
		return t >= 0 && typeof e[t] == "function" ? {
			callback: e[t],
			args: e.slice(0, t)
		} : {
			callback: null,
			args: e
		};
	};
	t.exports = (e) => (t) => (...r) => {
		let { args: i, callback: a } = n(r);
		if (typeof a == "function") e(t, ...i).then((e) => {
			a(null, e);
		}).catch((e) => {
			a(e);
		});
		else return e(t, ...i);
	};
})), Oe = /* @__PURE__ */ O(((e, t) => {
	t.exports = (e) => {
		let t = [
			"--terse",
			"--fields",
			"active,ssid,bssid,mode,chan,freq,signal,security,wpa-flags,rsn-flags",
			"device",
			"wifi",
			"list"
		];
		return e.iface && (t.push("ifname"), t.push(e.iface)), {
			cmd: "nmcli",
			args: t
		};
	};
})), z = /* @__PURE__ */ O(((e, t) => {
	t.exports = {
		percentageFromDB: (e) => 2 * (parseFloat(e) + 100),
		dBFromPercentage: (e) => parseFloat(e) / 2 - 100
	};
})), ke = /* @__PURE__ */ O(((e, t) => {
	var { dBFromPercentage: n } = z(), r = (e) => e.match(/[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}\\:[A-F0-9]{2}/);
	t.exports = (e) => e.split("\n").filter((e) => e !== "" && e.includes(":")).filter((e) => r(e)).map((e) => {
		let t = r(e), i = t[0].replace(/\\:/g, ":"), [a, o, s, c, l, u, d, f, p, m] = e.replace(t[0]).split(":");
		return {
			ssid: o,
			bssid: i,
			mac: i,
			mode: c,
			channel: parseInt(l),
			frequency: parseInt(u),
			signal_level: n(d),
			quality: parseInt(d),
			security: f === "(none)" ? "none" : f,
			security_flags: {
				wpa: p,
				rsn: m
			}
		};
	});
})), Ae = /* @__PURE__ */ O(((e, t) => {
	var n = L(), r = R(), i = Oe(), a = ke();
	t.exports = r((e) => n(i(e)).then((e) => a(e)));
})), je = /* @__PURE__ */ O(((e, t) => {
	t.exports = (e, t) => {
		let n = ["-setairportnetwork"];
		return n.push(e.iface || "en0"), n.push(t.ssid), n.push(t.password), {
			cmd: "/usr/sbin/networksetup",
			args: n
		};
	};
})), Me = /* @__PURE__ */ O(((e, t) => {
	var n = L(), r = R(), i = je();
	t.exports = r((e, t) => n(i(e, t)));
})), Ne = /* @__PURE__ */ O(((e, t) => {
	t.exports = () => ({
		cmd: "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport",
		args: ["--scan"]
	});
})), Pe = /* @__PURE__ */ O(((e, t) => {
	var n = {}, r = 2412;
	for (let e = 1; e < 15; e++) n[e] = r, r += 5;
	r = 5180;
	for (let e = 36; e <= 64; e += 2) n[e] = r, r += 10;
	r = 5500;
	for (let e = 100; e <= 144; e += 2) n[e] = r, r += 10;
	r = 5745;
	for (let e = 149; e <= 161; e += 2) n[e] = r, r += 10;
	r = 5825;
	for (let e = 165; e <= 173; e += 4) n[e] = r, r += 20;
	t.exports = (e) => n[parseInt(e)];
})), Fe = /* @__PURE__ */ O(((e, t) => {
	var { percentageFromDB: n } = z(), r = Pe(), i = (e) => e.trim() !== "", a = (e) => {
		let t = e === "NONE" ? [{
			protocole: "NONE",
			flag: ""
		}] : e.split(" ").map((e) => e.match(/(.*)\((.*)\)/)).filter(Boolean).map(([, e, t]) => ({
			protocole: e,
			flag: t
		}));
		return {
			security: t.map((e) => e.protocole).join(" "),
			security_flags: t.filter((e) => e.flag).map((e) => `(${e.flag})`)
		};
	};
	t.exports = (e) => {
		let [, ...t] = e.split("\n");
		return t.filter(i).map((e) => e.trim()).map((e) => {
			let t = e.match(/(.*)\s+([a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}:[a-zA-Z0-9]{2}|)\s+(-[0-9]+)\s+([0-9]+).*\s+([A-Z]+)\s+([a-zA-Z-]+)\s+([A-Z0-9(,)\s/]+)/);
			if (t) {
				let [, e, i, o, s, c, l, u] = t, d = parseInt(s);
				return {
					mac: i,
					bssid: i,
					ssid: e.trim(),
					channel: d,
					frequency: r(d),
					signal_level: o,
					quality: n(o),
					...a(u)
				};
			}
			return !1;
		}).filter(Boolean);
	};
})), Ie = /* @__PURE__ */ O(((e, t) => {
	var n = L(), r = R(), i = Ne(), a = Fe();
	t.exports = r((e) => n(i(e)).then((e) => a(e)));
})), Le = /* @__PURE__ */ O(((e, t) => {
	t.exports = (e, t) => {
		let n = ["-removepreferredwirelessnetwork"];
		return n.push(e.iface || "en0"), n.push(t.ssid), {
			cmd: "/usr/sbin/networksetup",
			args: n
		};
	};
})), Re = /* @__PURE__ */ O(((e, t) => {
	t.exports = (e) => {
		if (e && e.includes("was not found in the preferred networks list")) throw Error(e.trim());
	};
})), ze = /* @__PURE__ */ O(((e, t) => {
	var n = L(), r = R(), i = Le(), a = Re();
	t.exports = r((e, t) => n(i(e, t)).then((e) => a(e)));
})), Be = /* @__PURE__ */ O(((e, t) => {
	t.exports = () => ({
		cmd: "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport",
		args: ["--getinfo"]
	});
})), Ve = /* @__PURE__ */ O(((e, t) => {
	var { percentageFromDB: n } = z(), r = Pe(), i = /[ ]*agrCtlRSSI: (.*)/, a = /[ ]*BSSID: ([0-9A-Fa-f:]*)/, o = /[ ]*SSID: (.*)/, s = /[ ]*link auth: (.*)/, c = /[ ]*channel: (.*)/, l = (e) => e.split(":").map((e) => e.length === 1 ? `0${e}` : e).join(":");
	t.exports = (e) => {
		let t = e.split("\n"), u = [], d = {};
		return t.forEach((e) => {
			let t = e.match(i);
			if (t) {
				d.signal_level = parseInt(t[1]), d.quality = n(d.signal_level);
				return;
			}
			let f = e.match(a);
			if (f) {
				d.bssid = l(f[1]), d.mac = d.bssid;
				return;
			}
			let p = e.match(o);
			if (p) {
				d.ssid = p[1];
				return;
			}
			let m = e.match(s);
			if (m) {
				d.security = m[1], d.security_flags = [];
				return;
			}
			let h = e.match(c);
			h && (d.channel = h[1], d.frequency = r(d.channel), u.push(d), d = {});
		}), u;
	};
})), He = /* @__PURE__ */ O(((e, t) => {
	var n = L(), r = R(), i = Be(), a = Ve();
	t.exports = r((e) => n(i(e)).then((e) => a(e)));
})), B = /* @__PURE__ */ pe((/* @__PURE__ */ O(((e) => {
	var t = xe(), n = be(), r = Se(), i = Ce(), a = we(), o = Te(), s = Ee(), c = De(), l = Ae(), u = Me(), d = Ie(), f = ze(), p = He(), m = {
		debug: !1,
		iface: null
	};
	function h(h) {
		h && h.debug && (m.debug = h.debug), h && h.iface && (m.iface = h.iface);
		let g = () => {
			throw Error("ERROR : not available for this OS");
		}, _ = () => {
			throw Error("ERROR : not available for this OS");
		}, v = () => {
			throw Error("ERROR : not available for this OS");
		}, y = () => {
			throw Error("ERROR : not available for this OS");
		}, b = () => {
			throw Error("ERROR : not available for this OS");
		};
		switch (process.platform) {
			case "linux":
				_ = a(m), g = l(m), v = o(m), y = s(m), b = c(m);
				break;
			case "darwin":
				_ = u(m), g = d(m), y = f(m), b = p(m);
				break;
			case "win32":
				_ = t(m), g = n(m), v = r(m), b = i(m);
				break;
			default: throw Error("ERROR : UNRECOGNIZED OS");
		}
		e.scan = g, e.connect = _, e.disconnect = v, e.deleteConnection = y, e.getCurrentConnections = b;
	}
	e.init = h, e.scan = () => {
		throw Error("ERROR : use init before");
	}, e.connect = () => {
		throw Error("ERROR : use init before");
	}, e.disconnect = () => {
		throw Error("ERROR : use init before");
	}, e.getCurrentConnections = () => {
		throw Error("ERROR : use init before");
	}, e.deleteConnection = () => {
		throw Error("ERROR : use init before");
	};
})))(), 1), Ue = a(r), V = process.platform === "win32", We = process.platform === "linux";
B.init({ iface: null });
async function H(e, t) {
	let { stdout: n } = await Ue(e, t, {
		windowsHide: !0,
		timeout: 12e3
	});
	return n;
}
async function U(...e) {
	try {
		return await H("netsh", ["wlan", ...e]);
	} catch (e) {
		let t = G([e.stdout, e.stderr].filter(Boolean).join("\n"));
		throw t ? Error(t) : e;
	}
}
var W = (e) => Math.min(100, Math.max(0, Number(e) || 0)), Ge = (e) => e.replace(/[<>&"']/g, (e) => ({
	"<": "&lt;",
	">": "&gt;",
	"&": "&amp;",
	"\"": "&quot;",
	"'": "&apos;"
})[e]);
function G(e) {
	if (/location|access is denied/i.test(e)) return "Allow Location access for desktop apps in Windows Settings, then rescan.";
	if (/no wireless interface|wireless local area network service|wlan autoconfig|radio.*off/i.test(e)) return "Wi-Fi is unavailable. Check that Wi-Fi is enabled in Windows.";
}
function Ke(e) {
	let t = G(e);
	if (t) throw Error(t);
	let n = [], r;
	for (let t of e.split(/\r?\n/)) {
		let e = t.match(/^\s*SSID\s+\d+\s*: ?(.*)$/i);
		if (e) {
			r = e[1] ? {
				ssid: e[1],
				signal: 0,
				security: "",
				encryption: ""
			} : void 0, r && n.push(r);
			continue;
		}
		if (!r) continue;
		let i = t.match(/^\s*Signal\s*:\s*(\d+)\s*%/i), a = t.match(/^\s*Authentication\s*:\s*(.*)$/i), o = t.match(/^\s*Encryption\s*:\s*(.*)$/i);
		i && (r.signal = Math.max(r.signal, W(i[1]))), a && (r.security = a[1].trim()), o && (r.encryption = o[1].trim());
	}
	return n;
}
function qe(e) {
	let t = G(e);
	if (t) throw Error(t);
	let n = e.match(/^\s*SSID[ \t]*: ?([^\r\n]*)/im)?.[1], r = e.match(/^\s*Signal[ \t]*:\s*(\d+)\s*%/im)?.[1];
	return n ? {
		ssid: n,
		signal: W(r)
	} : null;
}
async function Je() {
	return Ke(await U("show", "networks", "mode=bssid"));
}
async function Ye() {
	let e = await U("show", "profiles");
	return new Set(Array.from(e.matchAll(/^\s*(?:All User|Current User|Group Policy) Profile[ \t]*: ?([^\r\n]*)/gim), (e) => e[1]));
}
function Xe(e) {
	return /^(?:open|none|--|\(none\))$/i.test(e.security) && (!e.encryption || /^none$/i.test(e.encryption));
}
async function Ze() {
	let e = V ? await Ye().catch(() => /* @__PURE__ */ new Set()) : /* @__PURE__ */ new Set(), t = V ? await Je() : await B.default.scan(), n = /* @__PURE__ */ new Map();
	for (let r of t) {
		if (!r.ssid) continue;
		let t = W(r.signal ?? r.quality ?? (r.signal_level + 100) * 2);
		(n.get(r.ssid)?.signal ?? -1) >= t || n.set(r.ssid, {
			ssid: r.ssid,
			signal: t,
			isKnown: e.has(r.ssid),
			security: Xe(r) ? "none" : r.security || "unknown"
		});
	}
	return [...n.values()].sort((e, t) => t.signal - e.signal || e.ssid.localeCompare(t.ssid));
}
async function K() {
	if (V) return qe(await U("show", "interfaces"));
	let [e] = await B.default.getCurrentConnections();
	return e?.ssid ? {
		ssid: e.ssid,
		signal: W(e.quality ?? (e.signal_level + 100) * 2),
		iface: e.iface
	} : null;
}
async function Qe() {
	let e = await K();
	return {
		wifiConnected: !!e,
		activeSsid: e?.ssid ?? null,
		signalStrength: e?.signal ?? 0
	};
}
function $e(e, t) {
	let n = Xe(e), r = /personal/i.test(e.security), i = n ? "open" : r && /WPA2/i.test(e.security) ? "WPA2PSK" : r && /WPA3/i.test(e.security) ? "WPA3SAE" : r && /WPA-/i.test(e.security) ? "WPAPSK" : null;
	if (!i) throw Error("Set up a profile for this network in Windows Wi-Fi settings first.");
	let a = i !== "WPA3SAE" && /^[0-9a-f]{64}$/i.test(t);
	if (!n && !a && (t.length < 8 || t.length > 63)) throw Error("Enter a Wi-Fi password of 8 to 63 characters.");
	let o = Ge(e.ssid), s = Buffer.from(e.ssid, "utf8").toString("hex").toUpperCase(), c = n ? "none" : /TKIP/i.test(e.encryption) ? "TKIP" : "AES", l = n ? "" : "<sharedKey><keyType>" + (a ? "networkKey" : "passPhrase") + "</keyType><protected>false</protected><keyMaterial>" + Ge(t) + "</keyMaterial></sharedKey>";
	return "<?xml version=\"1.0\" encoding=\"UTF-8\"?><WLANProfile xmlns=\"http://www.microsoft.com/networking/WLAN/profile/v1\"><name>" + o + "</name><SSIDConfig><SSID><hex>" + s + "</hex></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>manual</connectionMode><MSM><security><authEncryption><authentication>" + i + "</authentication><encryption>" + c + "</encryption><useOneX>false</useOneX></authEncryption>" + l + "</security></MSM></WLANProfile>";
}
async function et(e, t) {
	if (!(await Ye().catch(() => /* @__PURE__ */ new Set())).has(e) || t) {
		let n = (await Je()).find((t) => t.ssid === e);
		if (!n) throw Error("This network is no longer in range. Rescan and try again.");
		let r = $e(n, t), i = await l(y(g(), "stiya-wifi-")), a = y(i, "profile.xml");
		try {
			await h(a, r, { mode: 384 }), await U("add", "profile", "filename=" + a, "user=current");
		} catch {
			throw Error("Windows could not save the Wi-Fi profile.");
		} finally {
			await p(a, { force: !0 }).catch(() => {}), await m(i).catch(() => {});
		}
	}
	await U("connect", "name=" + e, "ssid=" + e);
}
async function tt(e, t) {
	for (let t = 0; t < 10; t++) {
		if (e(await K())) return;
		await b(750);
	}
	throw Error(t);
}
var nt = !1;
async function rt(e, t) {
	if (nt) return {
		success: !1,
		error: "A Wi-Fi operation is already running."
	};
	nt = !0;
	try {
		return await e(), { success: !0 };
	} catch (e) {
		return {
			success: !1,
			error: e?.cmd || !e?.message ? t : e.message
		};
	} finally {
		nt = !1;
	}
}
function it({ ssid: e, password: t } = {}) {
	return typeof e != "string" || !e || Buffer.byteLength(e) > 32 || /[\x00-\x1f]/.test(e) || typeof t != "string" || t.length > 128 || /[\x00-\x1f]/.test(t) ? {
		success: !1,
		error: "Invalid network name or password."
	} : rt(async () => {
		if (V) await et(e, t);
		else if (We) {
			let n = [
				"--wait",
				"10",
				"device",
				"wifi",
				"connect",
				e
			];
			t && n.push("password", t), await H("nmcli", n);
		} else await B.default.connect({
			ssid: e,
			password: t
		});
		await tt((t) => t?.ssid === e, "Could not join this network. Check the password and try again.");
	}, "Could not join this network. Check the password and try again.");
}
function at() {
	return rt(async () => {
		let e = await K();
		if (e) {
			if (V) await U("disconnect");
			else if (We && e.iface) await H("nmcli", [
				"device",
				"disconnect",
				e.iface
			]);
			else throw Error("Disconnect this network from your system Wi-Fi settings.");
			await tt((t) => t?.ssid !== e.ssid, "Wi-Fi is still connected.");
		}
	}, "Could not disconnect from Wi-Fi.");
}
//#endregion
//#region electron/localFiles.js
var ot = a(r), st = 64 * 1024 * 1024, ct = new Map(Object.entries({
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
})), q = class extends Error {};
function lt(e) {
	return typeof e == "string" && e.length > 0 && !e.startsWith(".") && !/[\/\\\x00-\x1f\x7f]/.test(e);
}
function J(e) {
	if (!lt(e) || Buffer.byteLength(e) > 255) throw new q("Enter a valid name for a visible file or folder.");
}
function ut(e) {
	return e.length ? "home:" + e.join("/") : "root";
}
function dt(e) {
	if (e === "root" || e === null) return [];
	if (typeof e != "string" || !e.startsWith("home:") || e.length > 8192) throw new q("This location is outside Home.");
	let t = e.slice(5).split("/");
	return t.forEach(J), t;
}
function ft(e) {
	return ct.get(v(e).slice(1).toLowerCase()) ?? "application/octet-stream";
}
function Y(e, t) {
	let n = e.at(-1), r = e.length > 1 ? ut(e.slice(0, -1)) : null, i = {
		_id: ut(e),
		name: n,
		owner: "",
		createdAt: t.birthtime.toISOString(),
		updatedAt: t.mtime.toISOString()
	};
	return t.isDirectory() ? {
		...i,
		parent: r
	} : {
		...i,
		originalName: n,
		mimeType: ft(n),
		size: t.size,
		diskPath: "",
		folder: r
	};
}
function pt({ home: e, pickFile: t, pickDestination: n, trashItem: r }) {
	async function i(t, n) {
		let r = dt(t), i = y(await f(e), ...r);
		if (await f(i) !== i) throw new q("Symbolic links are unavailable in Home.");
		let a = await s(i);
		if (n === "folder" ? !a.isDirectory() : !a.isFile()) throw new q(n === "folder" ? "This is not a folder." : "This is not a regular file.");
		return {
			parts: r,
			path: i,
			stat: a
		};
	}
	async function a(e, t) {
		let n = await i(e, t);
		if (!n.parts.length) throw new q("Home cannot be changed.");
		return n;
	}
	let l = {
		async list({ id: e }) {
			let { path: t, parts: n } = await i(e, "folder"), r = await d(t, { withFileTypes: !0 }), a = [], o = [];
			for (let e of r) {
				if (!lt(e.name) || !e.isDirectory() && !e.isFile()) continue;
				let r = [...n, e.name], i = await s(y(t, e.name)).catch((e) => {
					if (e.code !== "ENOENT") throw e;
					return null;
				});
				i?.isDirectory() && a.push(Y(r, i)), i?.isFile() && o.push(Y(r, i));
			}
			let c = (e, t) => e.name.localeCompare(t.name, void 0, { numeric: !0 });
			return {
				folders: a.sort(c),
				files: o.sort(c)
			};
		},
		async create({ parent: e, name: t }) {
			J(t);
			let n = await i(e, "folder"), r = y(n.path, t);
			return await c(r), Y([...n.parts, t], await s(r));
		},
		async rename({ id: e, kind: t, name: n }) {
			J(n);
			let r = await a(e, t);
			if (n === r.parts.at(-1)) return Y(r.parts, r.stat);
			let o = await i(ut(r.parts.slice(0, -1)), "folder"), c = y(o.path, n);
			if (await s(c).then(() => !0, (e) => {
				if (e.code !== "ENOENT") throw e;
				return !1;
			}) || (await ot("/usr/bin/mv", [
				"--no-clobber",
				"--no-target-directory",
				"--",
				r.path,
				c
			], { timeout: 5e3 }), await s(r.path).then(() => !0, (e) => {
				if (e.code !== "ENOENT") throw e;
				return !1;
			}))) throw new q("A file or folder with that name already exists.");
			return Y([...o.parts, n], await s(c));
		},
		async trash({ id: e, kind: t }) {
			return await r((await a(e, t)).path), null;
		},
		async read({ id: e }) {
			let t = await a(e, "file"), n = await u(t.path, S.O_RDONLY | S.O_NOFOLLOW | S.O_NONBLOCK);
			try {
				let e = await n.stat();
				if (!e.isFile()) throw new q("This is not a regular file.");
				if (e.size > st) throw new q("This file is too large to preview. Use Save a Copy.");
				let r = Buffer.alloc(e.size), i = 0;
				for (; i < r.length;) {
					let { bytesRead: e } = await n.read(r, i, r.length - i, i);
					if (!e) break;
					i += e;
				}
				return {
					bytes: new Uint8Array(r.buffer, r.byteOffset, i),
					mimeType: ft(t.parts.at(-1))
				};
			} finally {
				await n.close();
			}
		},
		async import({ folder: e }, n) {
			let r = await t(n);
			if (!r) return null;
			let a = _(r);
			if (J(a), !(await s(r)).isFile()) throw new q("Choose a regular file to import.");
			let c = await i(e, "folder"), l = y(c.path, a);
			return await o(r, l, S.COPYFILE_EXCL), Y([...c.parts, a], await s(l));
		},
		async saveCopy({ id: e }, t) {
			let r = await n(t, (await a(e, "file")).parts.at(-1));
			return r ? (await o((await a(e, "file")).path, r, S.COPYFILE_EXCL), !0) : !1;
		}
	};
	return async function(e, t, n) {
		try {
			if (!Object.hasOwn(l, e) || !t || typeof t != "object") throw new q("Unsupported file operation.");
			if ((e === "rename" || e === "trash") && t.kind !== "file" && t.kind !== "folder") throw new q("Unsupported file type.");
			return {
				success: !0,
				data: await l[e](t, n),
				error: null
			};
		} catch (t) {
			let n = "The filesystem could not complete this operation.";
			return t instanceof q ? n = t.message : t.code === "ENOENT" ? n = "This file or folder no longer exists." : t.code === "EEXIST" ? n = "A file or folder with that name already exists." : t.code === "EACCES" || t.code === "EPERM" ? n = "Linux denied access to this location." : t.code === "ENOSPC" ? n = "This drive has no free space." : e === "trash" && (n = "This item could not be moved to Trash."), {
				success: !1,
				data: null,
				error: n
			};
		}
	};
}
//#endregion
//#region electron/rss.js
function mt(e, t, n = 8e3) {
	let r;
	try {
		r = new URL(t);
	} catch {
		return Promise.reject(/* @__PURE__ */ Error("Invalid RSS feed address."));
	}
	return r.protocol !== "https:" || r.username || r.password ? Promise.reject(/* @__PURE__ */ Error("RSS feeds must use an HTTPS address without credentials.")) : new Promise((t, i) => {
		let a = e(r.href), o = [], s = 0, c = !1, l = (e, n) => {
			c || (c = !0, clearTimeout(u), e ? i(e) : t(n));
		}, u = setTimeout(() => {
			l(/* @__PURE__ */ Error("The news feed request timed out. Please try again.")), a.abort();
		}, n);
		a.setHeader("Accept", "application/rss+xml, application/atom+xml, application/xml, text/xml"), a.on("response", (e) => {
			if (e.statusCode < 200 || e.statusCode >= 300) {
				l(/* @__PURE__ */ Error(`The news feed returned HTTP ${e.statusCode}. Please try again later.`)), a.abort();
				return;
			}
			e.on("data", (e) => {
				if (c) return;
				let t = Buffer.from(e);
				if (s += t.length, s > 2 * 1024 * 1024) {
					l(/* @__PURE__ */ Error("The news feed response is too large.")), a.abort();
					return;
				}
				o.push(t);
			}), e.on("end", () => l(null, Buffer.concat(o).toString("utf8"))), e.on("error", () => l(/* @__PURE__ */ Error("The news feed response was interrupted."))), e.on("aborted", () => l(/* @__PURE__ */ Error("The news feed response was interrupted.")));
		}), a.on("error", () => l(/* @__PURE__ */ Error("Could not connect to the news feed. Check your connection and try again."))), a.end();
	});
}
//#endregion
//#region electron/linkRouting.js
function ht(e) {
	try {
		let t = new URL(e);
		return (t.protocol === "http:" || t.protocol === "https:") && !t.username && !t.password ? t.href : null;
	} catch {
		return null;
	}
}
function gt(e, t) {
	e.setWindowOpenHandler(({ url: e }) => {
		let n = ht(e);
		return n && t(n), { action: "deny" };
	});
}
//#endregion
//#region electron/main.js
var _t = "persist:webcontent", vt = /* @__PURE__ */ new WeakSet(), X = /* @__PURE__ */ new Map(), Z = /* @__PURE__ */ new WeakMap(), yt = 0, bt = ee(ae(import.meta.url)), xt = process.platform === "linux" && process.env.STIYA_LIVE_SESSION === "1";
function St() {
	let e = t.networkInterfaces();
	for (let [t, n] of Object.entries(e)) {
		if (!n || n.some((e) => e.internal)) continue;
		let e = t.toLowerCase();
		if ((e.includes("eth") || e.includes("en") || e.includes("ethernet")) && n.some((e) => e.address && !e.internal)) return !0;
	}
	return !1;
}
function Ct(e) {
	if (e.isComposing) return;
	let t = e.key.toLowerCase();
	if (e.control || e.meta) {
		if (e.alt) return;
		if (t === "tab" || t === "pageup" || t === "pagedown") return e.shift || t === "pageup" ? "previous" : "next";
		if (t === "t") return e.shift ? "reopen" : "new";
		if (e.shift && t === "delete") return "siteData";
		if (e.shift && t === "o") return "bookmarks";
		if (t === "n") return e.shift ? "privateWindow" : "window";
		if (t === "+" || t === "=") return "zoomIn";
		if (e.shift) return;
		if (t === "j") return "downloads";
		if (t === "f") return "find";
		if (t === "p") return "print";
		if (t === "-") return "zoomOut";
		if (t === "0") return "zoomReset";
		if (t === "d") return "bookmark";
		if (t === "h") return "history";
		if (t === "w") return "close";
		if (t === "l") return "address";
		if (t === "r") return "reload";
	}
	if (e.alt && t === "arrowleft") return "back";
	if (e.alt && t === "arrowright") return "forward";
	if (t === "f5") return "reload";
}
function wt(e) {
	if (e === "about:blank") return !0;
	try {
		let t = new URL(e);
		return t.protocol === "http:" || t.protocol === "https:";
	} catch {
		return !1;
	}
}
function Tt(e, t) {
	if (Z.has(e)) return;
	let n = [];
	Z.set(e, n), e.on("will-download", (e, r, i) => {
		let a = {
			id: ++yt,
			name: r.getFilename(),
			received: 0,
			total: r.getTotalBytes(),
			state: "progressing"
		};
		n.unshift(a), n.length > 100 && n.pop();
		let o = (e) => {
			a.received = r.getReceivedBytes(), a.total = r.getTotalBytes(), a.state = r.isPaused() && e === "progressing" ? "paused" : e;
		}, s = t ? i?.hostWebContents : void 0;
		r.on("updated", (e, t) => o(t)), r.once("done", (e, t) => {
			o(t), (t === "completed" || t === "interrupted") && s && vt.has(s) && !s.isDestroyed() && s.send("stiya-browser:download-finished", {
				id: a.id,
				name: a.name,
				state: t
			});
		});
	});
}
function Et(e) {
	vt.add(e), gt(e, (t) => e.send("stiya-browser:open-url", t)), e.on("will-navigate", (t, n) => {
		let r = ht(typeof n == "string" ? n : t.url);
		if (!r) return;
		let i = new URL(e.getURL());
		i.protocol !== "file:" && i.origin === new URL(r).origin || (t.preventDefault(), e.send("stiya-browser:open-url", r));
	}), e.on("will-attach-webview", (e, t, n) => {
		if (n.partition !== _t && !/^stiya-private-[a-z0-9]{10,}$/i.test(n.partition)) return;
		if (!wt(n.src)) {
			e.preventDefault();
			return;
		}
		let r = ne.fromPartition(n.partition);
		X.set(n.partition, r), Tt(r, n.partition === _t), delete t.preload, Object.assign(t, {
			sandbox: !0,
			contextIsolation: !0,
			nodeIntegration: !1,
			nodeIntegrationInSubFrames: !1,
			webSecurity: !0
		});
	}), e.on("did-attach-webview", (t, n) => {
		let r = Z.has(n.session);
		if (gt(n, (t) => {
			r ? e.send("stiya-browser:guest-action", n.id, { url: t }) : e.send("stiya-browser:open-url", t);
		}), !r) return;
		let i = (e) => {
			e.isMainFrame && !wt(e.url) && e.preventDefault();
		};
		n.on("will-navigate", i), n.on("will-redirect", i), n.on("before-input-event", (t, r) => {
			let i = Ct(r);
			i && (t.preventDefault(), r.type === "keyDown" && !r.isAutoRepeat && e.send("stiya-browser:guest-action", n.id, { command: i }));
		});
	});
}
function Dt() {
	let e = x(bt, "preload.mjs"), t = n.existsSync(e) ? e : x(bt, "preload.js"), r = new C({
		width: 1200,
		height: 800,
		webPreferences: {
			devTools: !xt,
			webviewTag: !0,
			contextIsolation: !0,
			sandbox: !0,
			nodeIntegration: !1,
			nodeIntegrationInWorker: !1,
			backgroundThrottling: !0,
			preload: t
		}
	});
	Et(r.webContents), r.maximize();
	let i = process.env.VITE_DEV_SERVER_URL;
	(!w.isPackaged && i ? r.loadURL(i) : r.loadFile(x(bt, "../dist/index.html"))).catch((e) => console.error("Failed to load StiyaOS:", e)), (xt || !w.isPackaged) && r.removeMenu(), !w.isPackaged && i && r.webContents.openDevTools({ mode: "detach" });
}
function Q(e) {
	if (!vt.has(e.sender) || e.senderFrame !== e.sender.mainFrame) throw Error("This feature is only available in the Stiya desktop.");
	let t = new URL(e.senderFrame.url), n = process.env.VITE_DEV_SERVER_URL, r = new URL("data:text/html;base64,PCFkb2N0eXBlIGh0bWw+CjxodG1sIGxhbmc9ImVuIj4KICA8aGVhZD4KICAgIDxtZXRhIGNoYXJzZXQ9IlVURi04IiAvPgogICAgPGxpbmsgcmVsPSJpY29uIiB0eXBlPSJpbWFnZS9zdmcreG1sIiBocmVmPSIuL2Zhdmljb24uc3ZnIiAvPgogICAgPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLjAiIC8+CiAgICA8dGl0bGU+U3RpeWFPUyAtIERldmVsb3BlZCBieSBIYXJzaCBLdW1hciBTaW5naCAoUnlvSGFyc2gpPC90aXRsZT4KICAgIDxzY3JpcHQgdHlwZT0ibW9kdWxlIiBjcm9zc29yaWdpbiBzcmM9Ii4vYXNzZXRzL2luZGV4LWZLNUdWNnNpLmpzIj48L3NjcmlwdD4KICAgIDxsaW5rIHJlbD0ic3R5bGVzaGVldCIgY3Jvc3NvcmlnaW4gaHJlZj0iLi9hc3NldHMvaW5kZXgtQ1lBNzV4RG8uY3NzIj4KICA8L2hlYWQ+CiAgPGJvZHk+CiAgICA8ZGl2IGlkPSJyb290Ij48L2Rpdj4KICA8L2JvZHk+CjwvaHRtbD4K", "" + import.meta.url);
	if (!(t.protocol === "file:" ? ae(t) === ae(r) : n && t.origin === new URL(n).origin)) throw Error("Invalid desktop request.");
}
function $(e) {
	return Q(e), ne.fromPartition(_t);
}
if (process.platform === "linux") {
	D.handle("stiya-bluetooth:action", (e, t, n) => (Q(e), ve(t, n))), D.handle("stiya-linux:setting", (e, t) => (Q(e), ge(t)));
	let e = pt({
		home: w.getPath("home"),
		pickFile: async (e) => {
			let t = C.fromWebContents(e.sender), n = { properties: ["openFile"] }, r = t ? await T.showOpenDialog(t, n) : await T.showOpenDialog(n);
			return r.canceled ? null : r.filePaths[0];
		},
		pickDestination: async (e, t) => {
			let n = C.fromWebContents(e.sender), r = {
				title: "Save a copy",
				defaultPath: x(w.getPath("downloads"), t)
			}, i = n ? await T.showSaveDialog(n, r) : await T.showSaveDialog(r);
			return i.canceled ? null : i.filePath;
		},
		trashItem: (e) => re.trashItem(e)
	});
	D.handle("stiya-files:operate", (t, n, r) => (Q(t), e(n, r, t)));
}
D.handle("stiya-browser:downloads", (e, t) => {
	$(e);
	let n = X.get(t);
	return n ? Z.get(n) ?? [] : [];
}), D.handle("stiya-browser:dispose-private", async (e, t) => {
	if ($(e), typeof t != "string" || !/^stiya-private-[a-z0-9]+$/i.test(t)) throw Error("Invalid private session.");
	let n = X.get(t);
	n && (X.delete(t), await n.closeAllConnections(), await n.clearData());
}), D.handle("stiya-browser:save-pdf", async (e, t) => {
	$(e);
	let r = Number.isSafeInteger(t) ? ie.fromId(t) : null;
	if (!r || r.hostWebContents !== e.sender || !Z.has(r.session)) throw Error("Invalid browser tab.");
	let i = await T.showSaveDialog(C.fromWebContents(e.sender), {
		title: "Save page as PDF",
		defaultPath: "page.pdf",
		filters: [{
			name: "PDF",
			extensions: ["pdf"]
		}]
	});
	if (i.canceled || !i.filePath) return !1;
	let a = await r.printToPDF({ printBackground: !0 });
	return await n.promises.writeFile(i.filePath, a), !0;
}), D.handle("stiya-browser:cookie-sites", async (e) => {
	let t = await $(e).cookies.get({}), n = /* @__PURE__ */ new Map();
	for (let e of t) {
		let t = e.domain?.replace(/^\./, "");
		t && n.set(t, (n.get(t) ?? 0) + 1);
	}
	return [...n].sort(([e], [t]) => e.localeCompare(t)).map(([e, t]) => ({
		domain: e,
		count: t
	}));
}), D.handle("stiya-browser:clear-data", async (e, t) => {
	let n = $(e);
	if (t?.kind === "cache") {
		await n.clearData({ dataTypes: ["cache"] });
		return;
	}
	let r = [
		"cookies",
		"backgroundFetch",
		"fileSystems",
		"indexedDB",
		"localStorage",
		"serviceWorkers",
		"webSQL"
	];
	if (t?.kind === "allSites") await n.clearData({ dataTypes: r });
	else if (t?.kind === "site" && typeof t.origin == "string" && wt(t.origin) && new URL(t.origin).origin === t.origin && t.origin !== "about:blank") await n.clearData({
		dataTypes: [...r, "cache"],
		origins: [t.origin],
		originMatchingMode: "origin-in-all-contexts"
	});
	else throw Error("Invalid browser data request.");
	await n.cookies.flushStore();
}), D.handle("wifi:scan", async (e) => {
	Q(e);
	try {
		return await Ze();
	} catch (e) {
		throw Error(e?.cmd ? "Failed to scan for Wi-Fi networks." : e.message);
	}
}), D.handle("wifi:connect", (e, t) => (Q(e), it(t))), D.handle("wifi:disconnect", (e) => (Q(e), at())), D.handle("network:status", async (e) => {
	Q(e);
	let t = await Qe().catch(() => ({
		wifiConnected: !1,
		activeSsid: null,
		signalStrength: 0
	}));
	return {
		ethernetConnected: St(),
		...t
	};
}), D.handle("fetch-rss", (e, t) => (Q(e), mt((e) => te.request(e), t))), w.whenReady().then(() => {
	Dt(), !xt && (E.register("F11", () => {
		let e = C.getFocusedWindow();
		e && e.setFullScreen(!e.isFullScreen());
	}), E.register("F12", () => {
		let e = C.getFocusedWindow();
		e && e.webContents.toggleDevTools();
	}));
}), w.on("window-all-closed", () => {
	process.platform !== "darwin" && (E.unregisterAll(), w.quit());
}), w.on("will-quit", () => E.unregisterAll());
//#endregion
export {};
