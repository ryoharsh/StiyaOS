import { AnimatePresence, motion } from "framer-motion";
import { useState, useEffect, useRef, useEffectEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useSetupStore } from "../../store/useSetupStore";
import { ProfileAvatar } from '../../components/ProfileAvatar';
import WifiIcon from "../../components/WifiIcon";

import { DesktopBackground } from '../../components/desktop/DesktopBackground';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { speak } from '../../utils/voiceController';
import { LockInput } from '../../components/LockInput';
import { matchesVerifier, type LockMethod, type LockVerifier } from '../../utils/lockSecret';

function AlternateUnlock({ method, record, onUnlock }: { method: LockMethod; record: LockVerifier; onUnlock: () => void }) {
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function verify(input: string) {
        if (busy || !input) return;
        if (method === 'pattern' && input.length < 4) {
            setValue('');
            setError('Connect at least four dots.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const valid = await matchesVerifier(input, record);
            if (!active.current) return;
            if (valid) onUnlock();
            else { setValue(''); setError('Incorrect ' + method + '. Try again.'); }
        } catch { if (active.current) setError('Unable to verify. Try again or choose another unlock method.'); }
        finally { if (active.current) setBusy(false); }
    }
    return <form onSubmit={event => { event.preventDefault(); void verify(value); }}><fieldset disabled={busy} className="grid gap-2">
        <LockInput method={method} value={value} setValue={setValue} onDraw={pattern => void verify(pattern)}
            minimal={method === 'pattern'} label={method === 'password' ? 'Lock password' : 'Draw to unlock. Keyboard users can select dots, then tab to Submit pattern.'} />
        <button type="submit" disabled={!value} className={method === 'pattern' ? 'sr-only focus-visible:not-sr-only focus-visible:rounded-full focus-visible:bg-white/15 focus-visible:px-4 focus-visible:py-2' : 'rounded-full bg-white/20 px-4 py-2'}>
            {method === 'pattern' ? 'Submit pattern' : 'Unlock'}
        </button>
        <p role="alert" className="min-h-5 text-center text-sm text-red-200">{error}</p>
    </fieldset></form>;
}

interface BatteryStatus extends EventTarget { level: number }
const PIN_LENGTH = 4;

function PinDots({ length, filled }: { length: number; filled: number }) {
    return (
        <div className="flex gap-4">
            {Array.from({ length }).map((_, i) => (
                <motion.div
                    key={i} initial={{ scale: 0.8 }} animate={{ scale: i < filled ? 1 : 0.9 }}
                    className={`w-4 h-4 rounded-full border-2 transition ${i < filled ? 'bg-amber-500 border-amber-500' : 'border-white/40'}`}
                />
            ))}
        </div>
    );
}

export default function LockscreenPage() {

    const navigate = useNavigate();
    const { lockClock, lockDate } = useStiyaSettings(state => state.preferences);
    const loginTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => { if (loginTimer.current) clearTimeout(loginTimer.current); }, []);
    const wizardData = useSetupStore((s) => s.wizardData);

    const [screenState, setScreenState] = useState<'locked' | 'keypad' | 'loading'>('locked');
    const cancelledSignIn = useRef(false);
    const [pin, setPin] = useState<string[]>(new Array(PIN_LENGTH).fill(''));
    const [shake, setShake] = useState(false);
    const [method, setMethod] = useState<'pin' | LockMethod>(wizardData.pin ? 'pin' : wizardData.lockMethods?.password ? 'password' : 'pattern');
    const [time, setTime] = useState(new Date());
    const [batteryLevel, setBatteryLevel] = useState<number | null>(null);

    const [wifiName, setWifiName] = useState('Wi-Fi');
    const [wifiConnected, setWifiConnected] = useState(false);
    const [wifiStrength, setWifiStrength] = useState(4);

    const userName = wizardData.pcName;
    const savedPinCode = wizardData?.pin;
    const availableMethods = (['pin', 'password', 'pattern'] as const).filter(item =>
        item === 'pin' ? !!wizardData.pin : !!wizardData.lockMethods?.[item]);

    useEffect(() => {
        let battery: BatteryStatus | undefined;
        let disposed = false;
        const updateBattery = () => { if (battery) setBatteryLevel(Math.round(battery.level * 100)); };
        const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryStatus> }).getBattery;
        void getBattery?.call(navigator).then(value => {
            if (disposed) return;
            battery = value;
            updateBattery();
            battery.addEventListener('levelchange', updateBattery);
        }).catch(() => {});
        return () => { disposed = true; battery?.removeEventListener('levelchange', updateBattery); };
    }, []);

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date()), 1000);
        const checkNetwork = async () => {
            if (window.networkAPI?.getStatus) {
                const status = await window.networkAPI.getStatus();
                if (status) {
                    setWifiConnected(!!status.wifiConnected);
                    setWifiName(status.wifiConnected && status.activeSsid ? status.activeSsid : 'Wi-Fi');
                    const sig = status.signalStrength;
                    setWifiStrength(sig > -50 ? 4 : sig > -60 ? 3 : sig > -70 ? 2 : sig > -80 ? 1 : 4);
                }
            }
        };

        checkNetwork();
        const netTimer = setInterval(checkNetwork, 4000);

        window.speechSynthesis?.getVoices();

        return () => {
            clearInterval(timer);
            clearInterval(netTimer);


        };
    }, []);

    useEffect(() => {
        if (screenState !== 'keypad') return;
        const resetLock = () => {
            clearTimeout(inactivityTimer);
            inactivityTimer = setTimeout(cancelAndLock, 100000);
        };
        let inactivityTimer: ReturnType<typeof setTimeout>;
        const evts: (keyof WindowEventMap)[] = ['mousemove', 'mousedown', 'keydown', 'touchstart'];
        evts.forEach(e => window.addEventListener(e, resetLock));
        resetLock();
        return () => { clearTimeout(inactivityTimer); evts.forEach(e => window.removeEventListener(e, resetLock)); };
    }, [screenState]);

    function cancelAndLock() {
        cancelledSignIn.current = true;
        setPin(new Array(PIN_LENGTH).fill(''));
        setScreenState('locked');
    }

    function showSignIn() {
        cancelledSignIn.current = false;
        setScreenState('keypad');
    }

    const unlock = () => {
        if (cancelledSignIn.current || loginTimer.current) return;
        setScreenState('loading');
        if (useStiyaSettings.getState().preferences.loginGreeting) {
            speak(`Welcome, ${wizardData.auth?.name || userName || 'user'}.`);
        }
        loginTimer.current = setTimeout(() => { navigate('/desktop'); }, 1500);
    };

    const handleDigitPress = (digit: string) => {
        if (screenState === 'loading' || loginTimer.current) return;
        const idx = pin.findIndex(d => d === '');
        if (idx === -1) return;
        const newPin = [...pin];
        newPin[idx] = digit;
        setPin(newPin);
        if (newPin.join('').length === PIN_LENGTH) {
            if (newPin.join('') === savedPinCode) {
                unlock();
            } else {
                setShake(true);
                setTimeout(() => setShake(false), 400);
                setPin(new Array(PIN_LENGTH).fill(''));
            }
        }
    };

    const handleBackspace = () => {
        const lastIdx = PIN_LENGTH - 1 - [...pin].reverse().findIndex(d => d !== '');
        if (lastIdx < PIN_LENGTH) { const newPin = [...pin]; newPin[lastIdx] = ''; setPin(newPin); }
    };

    const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
        if (screenState === 'loading' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
        if (screenState === 'locked') showSignIn();
        if (method !== 'pin' && event.key !== 'Escape') return;
        if (/^[0-9]$/.test(event.key)) { event.preventDefault(); handleDigitPress(event.key); }
        else if (event.key === 'Backspace') { event.preventDefault(); handleBackspace(); }
        else if (event.key === 'Escape') cancelAndLock();
    });

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div
            className="w-screen h-screen select-none overflow-hidden relative font-sans flex flex-col justify-between items-center bg-cover bg-center transition-all duration-700 p-12 text-white"
            onClick={() => screenState === 'locked' && showSignIn()}
        >
            <DesktopBackground target="lock" />
            <div className="absolute top-5 right-7 flex items-center gap-3 opacity-90 text-[13px] font-medium tracking-wide z-10 drop-shadow-sm">
                <span className="flex items-center gap-1.5 cursor-default">
                    <span className="text-[12px] opacity-85 font-medium">{wifiConnected ? wifiName : 'Disconnected'}</span>
                    <WifiIcon connected={wifiConnected} strength={wifiStrength} />
                </span>
                <span className="h-4 w-px bg-white/20" />
                <span className="flex items-center gap-1">
                    {batteryLevel !== null ? `${batteryLevel}%` : ''}
                    <BatteryIcon level={batteryLevel} />
                </span>
            </div>

            <div className={`absolute inset-0 transition-all duration-700 z-0 ${screenState !== 'locked' ? 'backdrop-blur-3xl bg-black/40' : ''}`} />
            <div className="absolute inset-0 z-0 pointer-events-none bg-gradient-to-b from-black/10 via-transparent to-black/30" />

            <AnimatePresence mode="wait">
                {screenState === 'locked' && (
                    <motion.div
                        key="clock" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}
                        className="flex flex-col items-center text-center mt-10 z-10 drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)]"
                    >
                        {lockClock && <h1 className="mt-[10vh] text-[clamp(4rem,14vw,8rem)] leading-none font-medium tracking-tight tabular-nums">{time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</h1>}
                        {lockDate && <p className="mt-3 text-sm tracking-wide text-white/85 sm:text-base">{time.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
                    </motion.div>
                )}
            </AnimatePresence>

            {screenState === 'locked' && <div className="z-10" />}

            <div className="w-full max-w-sm flex flex-col items-center mb-8 z-10">
                <AnimatePresence mode="wait">
                    {screenState === 'locked' && (
                        <motion.div key="locked" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -15 }} className="flex flex-col items-center text-center mt-20">
                            <p className="mt-1 text-sm tracking-wide text-white/85">Tap or press a key to unlock</p>
                        </motion.div>
                    )}

                    {screenState === 'keypad' && (
                        <motion.div key="active" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.25 }} className="flex flex-col items-center justify-center-safe w-full z-10 absolute inset-0 overflow-y-auto px-4 pt-14 pb-5" onClick={e => e.stopPropagation()}>
                            <div className="size-16 shrink-0 rounded-full border border-white/30 flex items-center justify-center shadow-2xl mb-3 overflow-hidden ring-4 ring-white/10">
                            <ProfileAvatar className="w-full h-full object-cover" alt={userName} /></div>
                            <h2 className="mb-5 text-xl font-medium tracking-tight text-white/95">{userName}</h2>
                            {method === 'pattern' && <p className="text-sm text-white/75">Draw to unlock</p>}
                            {method === 'pin' ? <><motion.div animate={shake ? { x: [0, -8, 8, -8, 0] } : { x: 0 }} transition={{ duration: 0.4 }} className="mb-4">
                                <PinDots length={PIN_LENGTH} filled={pin.filter(d => d !== '').length} />
                            </motion.div>
                            <div className="grid grid-cols-3 gap-6">
                                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key, i) => key === '' ? <div key={i} /> : (
                                    <button
                                        key={i} type="button" onClick={() => key === '⌫' ? handleBackspace() : handleDigitPress(key)}
                                        className={`w-16 h-16 rounded-full text-xl font-medium text-white transition active:scale-95 flex items-center justify-center cursor-pointer ${key === '⌫' ? 'bg-transparent' : 'bg-white/10 hover:bg-white/20'}`}
                                    >
                                        {key}
                                    </button>
                                ))}
                            </div>
                            </> : wizardData.lockMethods?.[method] && <AlternateUnlock key={method} method={method}
                                record={wizardData.lockMethods[method]!} onUnlock={unlock} />}
                            {availableMethods.length > 1 && <div className="mt-4 flex flex-wrap justify-center gap-2">
                                {availableMethods.filter(item => item !== method).map(item => <button key={item} type="button"
                                    className="rounded-full px-3 py-2 text-xs text-white/80 transition hover:bg-white/10 hover:text-white"
                                    onClick={() => { setMethod(item); setPin(new Array(PIN_LENGTH).fill('')); }}>
                                    Use {item === 'pin' ? 'PIN' : item}
                                </button>)}
                            </div>}
                            <button type="button"
                                className="mt-3 rounded-full px-3 py-2 text-xs text-white/80 transition hover:bg-white/10 hover:text-white"
                                onClick={cancelAndLock}>
                                Cancel &amp; Lock
                            </button>
                        </motion.div>
                    )}

                    {/* 🔄 Beautiful Progress Loader injected natively inside core switch streams */}
                    {screenState === 'loading' && (
                        <motion.div key="loader" className="flex justify-center items-center absolute inset-0 translate-y-44" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <motion.svg
                                width="70"
                                height="70"
                                viewBox="0 0 70 70"
                                animate={{ rotate: 360 }}
                                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            >
                                {/* Base Background Track Circle - Transparent with safe visibility depth */}
                                <circle
                                    cx="35"
                                    cy="35"
                                    r="25"
                                    fill="none"
                                    stroke="rgba(255, 255, 255, 0.1)"
                                    strokeWidth="5"
                                />

                                {/* Primary Loading Segment Ring Arc - Pure Amber-500 Color Tone */}
                                <circle
                                    cx="35"
                                    cy="35"
                                    r="25"
                                    fill="none"
                                    stroke="#f59e0b"
                                    strokeWidth="5"
                                    strokeLinecap="round"
                                    strokeDasharray="45 160"
                                />
                            </motion.svg>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}

function BatteryIcon({ level }: { level: number | null }) {
    return (
        <svg width="22" height="11" viewBox="0 0 22 11" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="0.5" y="0.5" width="18" height="10" rx="2.5" stroke="white" strokeOpacity="0.7" />
            <rect x="19.5" y="3.5" width="1.5" height="4" rx="0.75" fill="white" fillOpacity="0.7" />
            <rect x="2" y="2" width={Math.max(0, ((level ?? 100) / 100) * 15)} height="7" rx="1.5" fill="white" />
        </svg>
    );
}
