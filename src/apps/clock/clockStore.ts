import { create } from 'zustand';
import alarmSoundUrl from '../../assets/mp3/alarm.mp3';

export interface Alarm {
  id: string;
  time: string;
  label: string;
  repeat: boolean;
  dueAt: number | null;
}

interface Run {
  elapsed: number;
  startedAt: number | null;
}

interface Notice {
  id: string;
  kind: 'alarm' | 'timer';
  label: string;
}

interface ClockState {
  alarms: Alarm[];
  timer: { duration: number; remaining: number; endsAt: number | null };
  stopwatch: Run & { laps: number[] };
  notices: Notice[];
  saveAlarm: (fields: Pick<Alarm, 'time' | 'label' | 'repeat'>, id?: string) => void;
  toggleAlarm: (id: string) => void;
  removeAlarm: (id: string) => void;
  startTimer: (duration?: number) => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  toggleStopwatch: () => void;
  resetStopwatch: () => void;
  lap: () => void;
  tick: () => void;
  dismiss: (id: string) => void;
}

const alarmKey = 'stiya-clock-alarms-v1';
export const validAlarmTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function readAlarms(): Alarm[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(alarmKey) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((item): item is Alarm => item &&
      typeof item.id === 'string' && typeof item.label === 'string' && typeof item.repeat === 'boolean' &&
      validAlarmTime.test(item.time) && (item.dueAt === null || Number.isFinite(item.dueAt)));
  } catch { return []; }
}

function persistAlarms(alarms: Alarm[]) {
  try { localStorage.setItem(alarmKey, JSON.stringify(alarms)); }
  catch { /* Clock remains usable while this desktop session is open. */ }
  return alarms;
}

function nextAlarmTime(value: string, now = Date.now()) {
  const [hours, minutes] = value.split(':').map(Number);
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (next.getTime() <= now) next.setDate(next.getDate() + 1);
  return next.getTime();
}

export function elapsedTime(run: Run, now: number) {
  return run.elapsed + (run.startedAt === null ? 0 : Math.max(0, now - run.startedAt));
}

const defaultDuration = 5 * 60_000;

export const useClockStore = create<ClockState>((set, get) => ({
  alarms: readAlarms(),
  timer: { duration: defaultDuration, remaining: defaultDuration, endsAt: null },
  stopwatch: { elapsed: 0, startedAt: null, laps: [] },
  notices: [],
  saveAlarm(fields, id) {
    if (!validAlarmTime.test(fields.time)) return;
    const alarms = get().alarms;
    const existing = alarms.find(alarm => alarm.id === id);
    const alarm = { ...fields, id: id ?? crypto.randomUUID(), dueAt: existing?.dueAt === null ? null : nextAlarmTime(fields.time) };
    set({ alarms: persistAlarms(id ? alarms.map(item => item.id === id ? alarm : item) : [...alarms, alarm]) });
  },
  toggleAlarm(id) {
    set({ alarms: persistAlarms(get().alarms.map(alarm => alarm.id === id
      ? { ...alarm, dueAt: alarm.dueAt === null ? nextAlarmTime(alarm.time) : null } : alarm)) });
  },
  removeAlarm(id) {
    set({ alarms: persistAlarms(get().alarms.filter(alarm => alarm.id !== id)) });
  },
  startTimer(duration) {
    const timer = get().timer;
    if (timer.endsAt !== null) return;
    const remaining = duration ?? (timer.remaining || timer.duration);
    if (!Number.isFinite(remaining) || remaining <= 0) return;
    set({ timer: { duration: duration ?? timer.duration, remaining, endsAt: Date.now() + remaining } });
  },
  pauseTimer() {
    const timer = get().timer;
    if (timer.endsAt === null) return;
    get().tick();
    if (get().timer.endsAt === null) return;
    set({ timer: { ...timer, remaining: Math.max(0, timer.endsAt - Date.now()), endsAt: null } });
  },
  resetTimer() {
    const timer = get().timer;
    set({ timer: { ...timer, remaining: timer.duration, endsAt: null } });
  },
  toggleStopwatch() {
    const run = get().stopwatch;
    const now = Date.now();
    set({ stopwatch: { ...run, elapsed: elapsedTime(run, now), startedAt: run.startedAt === null ? now : null } });
  },
  resetStopwatch() {
    set({ stopwatch: { elapsed: 0, startedAt: null, laps: [] } });
  },
  lap() {
    const run = get().stopwatch;
    if (run.startedAt !== null) set({ stopwatch: { ...run, laps: [...run.laps, elapsedTime(run, Date.now())] } });
  },
  tick() {
    const now = Date.now();
    const { alarms, timer, notices } = get();
    const due = alarms.filter(alarm => alarm.dueAt !== null && alarm.dueAt <= now);
    const timerDone = timer.endsAt !== null && timer.endsAt <= now;
    if (!due.length && !timerDone) return;
    const newNotices: Notice[] = due.filter(alarm => now - (alarm.dueAt ?? 0) < 5 * 60_000)
      .map(alarm => ({ id: crypto.randomUUID(), kind: 'alarm', label: alarm.label || 'Alarm' }));
    if (timerDone) newNotices.push({ id: crypto.randomUUID(), kind: 'timer', label: 'Timer finished' });
    set({
      alarms: due.length ? persistAlarms(alarms.map(alarm => due.includes(alarm)
        ? { ...alarm, dueAt: alarm.repeat ? nextAlarmTime(alarm.time, now) : null } : alarm)) : alarms,
      timer: timerDone ? { ...timer, remaining: 0, endsAt: null } : timer,
      notices: [...notices, ...newNotices],
    });
  },
  dismiss(id) {
    set({ notices: get().notices.filter(notice => notice.id !== id) });
  },
}));

let audio: AudioContext | undefined;

export function enableClockSound() {
  if (typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch { /* The visual notification still works. */ }
}

export function playClockChime() {
  if (!audio || audio.state !== 'running') return;
  const context = audio;
  [587.33, 739.99, 880].forEach((frequency, index) => {
    const tone = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + index * .19;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, start);
    gain.gain.exponentialRampToValueAtTime(.16, start + .025);
    gain.gain.exponentialRampToValueAtTime(.001, start + .38);
    tone.connect(gain).connect(context.destination);
    tone.start(start);
    tone.stop(start + .39);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  });
}

let alarmBuffer: Promise<AudioBuffer> | undefined;

function loadAlarmBuffer(context: AudioContext) {
  alarmBuffer ??= fetch(alarmSoundUrl)
    .then(response => {
      if (!response.ok) throw new Error('Could not load the alarm sound');
      return response.arrayBuffer();
    })
    .then(bytes => context.decodeAudioData(bytes))
    .catch(error => {
      alarmBuffer = undefined;
      throw error;
    });
  return alarmBuffer;
}

export function playAlarmSound() {
  enableClockSound();
  const context = audio;
  if (!context) return;

  let cancelled = false;
  let source: AudioBufferSourceNode | undefined;
  void Promise.all([loadAlarmBuffer(context), context.resume()])
    .then(([buffer]) => {
      if (cancelled) return;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        source?.disconnect();
        source = undefined;
      };
      source.start();
    })
    .catch(() => { /* The desktop alert remains available if audio fails. */ });

  return () => {
    cancelled = true;
    if (source) {
      source.stop();
      source.disconnect();
    }
  };
}
