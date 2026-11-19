import { memo, useEffect, useEffectEvent, useRef, useState } from "react";
import type { WifiNetwork } from "../types";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { SignalIcon } from "../pages/Setup/Network/NetworkPage";

interface WifiPanelProps {
    visible: boolean;
    onBackPressed: () => void;
}

export const WifiPanel = memo(function WifiPanel({ visible, onBackPressed }: WifiPanelProps) {
    const scanInProgress = useRef(false);
    const operationInProgress = useRef(false);
    const statusRead = useRef(0);
    const statusInProgress = useRef(false);
    const panelSession = useRef(0);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [wifiList, setWifiList] = useState<WifiNetwork[]>([]);
    const [connection, setConnection] = useState<{ ssid: string; signal: number } | null>(null);
    const [isConnecting, setIsConnecting] = useState<string | null>(null);
    const [selected, setSelected] = useState<WifiNetwork | null>(null);
    const [password, setPassword] = useState('');

    const syncNetworkStatus = async () => {
        if (!window.networkAPI || operationInProgress.current || statusInProgress.current) return;
        const request = ++statusRead.current;
        statusInProgress.current = true;
        try {
            const status = await window.networkAPI.getStatus();
            if (request !== statusRead.current) return;
            setConnection(status.wifiConnected && status.activeSsid
                ? { ssid: status.activeSsid, signal: status.signalStrength }
                : null);
        } catch {
            // Keep the most recent status until the next successful refresh.
        } finally {
            statusInProgress.current = false;
        }
    };

    const handleScan = async () => {
        if (!window.networkAPI) {
            setError('Wi-Fi controls are available in the Stiya desktop app.');
            return;
        }
        if (scanInProgress.current || operationInProgress.current) return;

        scanInProgress.current = true;
        setIsLoading(true);
        setError(null);
        void syncNetworkStatus();
        try {
            setWifiList(await window.networkAPI.scanWifi());
        } catch (cause) {
            const message = cause instanceof Error ? cause.message : '';
            setError(message.match(/(?:Allow Location access|Wi-Fi is unavailable)[^.]+(?:\. [^.]+)?\./)?.[0]
                ?? 'Failed to scan for Wi-Fi networks.');
        } finally {
            scanInProgress.current = false;
            setIsLoading(false);
        }
    };

    function closePasswordPrompt() {
        setSelected(null);
        setPassword('');
        setError(null);
    }

    async function changeConnection(network: WifiNetwork, options: { disconnect?: boolean; password?: string } = {}) {
        if (!window.networkAPI || operationInProgress.current) return;
        const session = panelSession.current;
        operationInProgress.current = true;
        statusRead.current++;
        setIsConnecting(network.ssid);
        setError(null);
        try {
            const result = options.disconnect
                ? await window.networkAPI.disconnectWifi()
                : await window.networkAPI.connectWifi(network.ssid, options.password ?? '');

            if (!result.success) {
                if (session !== panelSession.current) return;
                if (!options.disconnect && network.isKnown && network.security !== 'none'
                    && options.password === undefined) {
                    setSelected(network);
                }
                setError(result.error ?? (options.disconnect ? 'Failed to disconnect.' : 'Failed to connect.'));
                return;
            }

            setConnection(options.disconnect ? null : { ssid: network.ssid, signal: network.signal });
            if (session === panelSession.current) closePasswordPrompt();
        } catch {
            if (session === panelSession.current) {
                setError(options.disconnect ? 'Failed to disconnect.' : 'Failed to connect.');
            }
        } finally {
            operationInProgress.current = false;
            setIsConnecting(null);
            void syncNetworkStatus();
        }
    }

    const handleConnectionToggle = (network: WifiNetwork) => {
        if (operationInProgress.current) return;
        if (network.ssid === connection?.ssid) {
            void changeConnection(network, { disconnect: true });
        } else if (network.isKnown || network.security === 'none') {
            void changeConnection(network);
        } else {
            closePasswordPrompt();
            setSelected(network);
        }
    };

    const scanOnOpen = useEffectEvent(handleScan);
    const pollStatus = useEffectEvent(syncNetworkStatus);
    const dismissPrompt = useEffectEvent(closePasswordPrompt);

    useEffect(() => {
        if (!visible) {
            dismissPrompt();
            return;
        }
        void scanOnOpen();
        const session = panelSession.current;
        const timer = setInterval(() => void pollStatus(), 3000);
        return () => {
            panelSession.current = session + 1;
            clearInterval(timer);
        };
    }, [visible]);

    const networks = connection && !wifiList.some(network => network.ssid === connection.ssid)
        ? [{ ...connection, isKnown: true, security: 'unknown' }, ...wifiList]
        : wifiList;

    return (
        <div
            data-stiya-panel="wifi"
            inert={!visible}
            className={`absolute z-40000 right-3 sm:right-5 bottom-20 w-[min(20rem,94vw)] bg-white/75 p-4 flex flex-col border border-white/50 backdrop-blur-2xl rounded-3xl shadow-2xl transition-all duration-300 ${visible ? 'win11-open pointer-events-auto' : 'win11-close opacity-0 pointer-events-none'
                }`}
        >
            {/* Header / Action Bar */}
            <div className="flex items-center justify-between rounded-2xl p-2.5 bg-white shadow-sm">
                <div className="flex items-center gap-2">
                    <button
                        onClick={onBackPressed}
                        className="p-1.5 hover:bg-gray-100 rounded-xl transition-colors"
                        aria-label="Back to quick settings"
                    >
                        <CaretLeftIcon />
                    </button>
                    <span className="text-sm font-medium text-gray-800">WiFi</span>
                </div>
                <button
                    onClick={handleScan}
                    disabled={isLoading || isConnecting !== null}
                    className="text-xs px-2.5 py-1.5 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors text-gray-700 font-medium disabled:opacity-50"
                >
                    {isLoading ? 'Scanning…' : 'Rescan'}
                </button>
            </div>

            {/* Error Message */}
            {error && !selected && <p role="alert" className="text-[11px] text-red-500 mt-2 px-1">{error}</p>}

            {/* Network List Container */}
            <div className="mt-2 space-y-1.5 overflow-y-auto max-h-60 pr-0.5" style={{ scrollbarWidth: 'none' }}>
                {networks.length > 0 ? (
                    networks.map(wifi => {
                        const isConnectedNetwork = connection?.ssid === wifi.ssid;

                        const isConnectingNetwork = wifi.ssid === isConnecting;

                        return (
                            <div
                                key={wifi.ssid}
                                className={`p-3 rounded-2xl w-full flex flex-col transition-colors shadow-sm bg-white border border-transparent ${isConnectedNetwork ? 'border-indigo-200/60 bg-indigo-50/20' : 'hover:bg-gray-50'
                                    }`}
                            >
                                <div className="flex gap-3 w-full items-start">
                                    <div className="mt-0.5 shrink-0 text-gray-700">
                                        <SignalIcon signal={isConnectedNetwork ? connection.signal : wifi.signal} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-semibold text-gray-900 truncate">{wifi.ssid}</p>
                                        <p className="text-[10px] text-gray-500">
                                            {isConnectedNetwork
                                                ? wifi.security === 'none' || wifi.security === 'unknown' ? 'Connected' : 'Connected, secured'
                                                : 'Available'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => handleConnectionToggle(wifi)}
                                    disabled={isConnecting !== null}
                                    className="text-[11px] font-medium px-3 py-1.5 mt-2 w-fit self-end text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all disabled:opacity-50"
                                >
                                    {isConnectingNetwork ? 'Connecting…' : isConnectedNetwork ? 'Disconnect' : 'Connect'}
                                </button>
                            </div>
                        );
                    })
                ) : (
                    !isLoading && <p className="text-xs text-gray-400 text-center py-6 bg-white/50 rounded-2xl">No networks found</p>
                )}
            </div>

            {/* Inline Password Dialog Container */}
            {visible && selected && (
                <div className="fixed inset-0 bg-black/20 backdrop-blur-xs flex items-center justify-center z-[50000]">
                    <form
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Connect to ${selected.ssid}`}
                        className="bg-white p-5 rounded-3xl w-72 shadow-2xl border border-gray-100"
                        onSubmit={event => {
                            event.preventDefault();
                            if (password) void changeConnection(selected, { password });
                        }}
                        onKeyDown={event => {
                            if (event.key === 'Escape') {
                                event.stopPropagation();
                                closePasswordPrompt();
                            }
                        }}
                    >
                        <h3 className="text-xs font-semibold mb-2 text-gray-800 truncate">Connect to {selected.ssid}</h3>
                        <input
                            type="password"
                            aria-label="Wi-Fi password"
                            autoComplete="off"
                            value={password}
                            disabled={isConnecting !== null}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white outline-none focus:ring-1 focus:ring-indigo-500 mb-4 transition-all"
                            autoFocus
                        />
                        {error && <p role="alert" className="text-[11px] text-red-500 mt-2 px-1">{error}</p>}
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={closePasswordPrompt}
                                className="px-3 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-100 rounded-xl transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={!password || isConnecting !== null}
                                className="px-3 py-1.5 text-xs font-medium bg-indigo-500 text-white rounded-xl hover:bg-indigo-600 transition-colors"
                            >
                                {isConnecting ? 'Connecting…' : 'Connect'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
});
