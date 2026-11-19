import { useStiyaSettings } from "../../store/useStiyaSettings";
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  AlarmIcon, ArrowCounterClockwiseIcon, ArrowUpRightIcon, ClockIcon, FlagIcon, GlobeHemisphereWestIcon,
  PauseIcon, PlayIcon, PlusIcon, WatchIcon, TimerIcon, TrashIcon,
} from '@phosphor-icons/react';
import { elapsedTime, enableClockSound, useClockStore, validAlarmTime, type Alarm } from './clockStore';
import './clock.css';

const views = [
  { key: 'clock', label: 'Clock', icon: ClockIcon, description: 'Your local time at a glance.' },
  { key: 'alarms', label: 'Alarms', icon: AlarmIcon, description: 'Set a reminder for a time that matters.' },
  { key: 'timer', label: 'Timer', icon: TimerIcon, description: 'Count down from a preset or your own duration.' },
  { key: 'stopwatch', label: 'Stopwatch', icon: WatchIcon, description: 'Track elapsed time and compare laps.' },
] as const;
type View = typeof views[number]['key'];

const pad = (value: number) => String(value).padStart(2, '0');
const timeParts = (ms: number) => {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [pad(Math.floor(seconds / 3600)), pad(Math.floor(seconds / 60) % 60), pad(seconds % 60)];
};
const formatElapsed = (ms: number) => timeParts(ms).join(':') + '.' + pad(Math.floor(ms / 10) % 100);
const formatAlarm = (time: string, militaryTime: boolean) => {
  if (militaryTime) return time;
  const [hours, minutes] = time.split(':').map(Number);
  return (hours % 12 || 12) + ':' + pad(minutes) + (hours < 12 ? ' AM' : ' PM');
};

function useNow(period: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!period) return;
    const id = window.setInterval(() => setNow(Date.now()), period);
    return () => window.clearInterval(id);
  }, [period]);
  return now;
}

function ClockFace({ time }: { time: Date }) {
  const seconds = time.getSeconds();
  const minutes = time.getMinutes() + seconds / 60;
  const hours = time.getHours() % 12 + minutes / 60;
  return <div className="stiya-clock__face" aria-hidden="true">
    {Array.from({ length: 60 }, (_, index) => <span key={index} className="stiya-clock__tick"
      data-major={index % 5 === 0} style={{ '--angle': index * 6 + 'deg' } as CSSProperties} />)}
    <span className="stiya-clock__numeral stiya-clock__numeral--top">12</span>
    <span className="stiya-clock__numeral stiya-clock__numeral--right">3</span>
    <span className="stiya-clock__numeral stiya-clock__numeral--bottom">6</span>
    <span className="stiya-clock__numeral stiya-clock__numeral--left">9</span>
    <span className="stiya-clock__hand stiya-clock__hand--hour" style={{ '--angle': hours * 30 + 'deg' } as CSSProperties} />
    <span className="stiya-clock__hand stiya-clock__hand--minute" style={{ '--angle': minutes * 6 + 'deg' } as CSSProperties} />
    <span className="stiya-clock__hand stiya-clock__hand--second" style={{ '--angle': seconds * 6 + 'deg' } as CSSProperties} />
    <span className="stiya-clock__pivot" />
  </div>;
}

function LocalClock({ openAlarms, militaryTime, setMilitaryTime }: {
  openAlarms: () => void;
  militaryTime: boolean;
  setMilitaryTime: (enabled: boolean) => void;
}) {
  const time = new Date(useNow(250));
  const alarms = useClockStore(state => state.alarms);
  const nextAlarm = alarms.filter(alarm => alarm.dueAt !== null).sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))[0];
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
  const offset = new Intl.DateTimeFormat('en', { timeZoneName: 'shortOffset' }).formatToParts(time).find(part => part.type === 'timeZoneName')?.value;
  const hours = time.getHours();
  return <>
    <section className="stiya-clock__hero" aria-label="Local time">
      <div className="stiya-clock__readout">
        <div className="stiya-clock__eyebrow"><span /> Local time</div>
        <time className="stiya-clock__digital" dateTime={time.toISOString()}>
          <span>{militaryTime ? pad(hours) : (hours % 12 || 12)}:{pad(time.getMinutes())}</span>
          <span className="stiya-clock__digital-side">
            <span>{pad(time.getSeconds())}</span>
            {!militaryTime && <small>{hours < 12 ? 'AM' : 'PM'}</small>}
          </span>
        </time>
        <p className="stiya-clock__date">{time.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
        <div className="stiya-clock__format" role="group" aria-label="Time format">
          <button type="button" aria-pressed={!militaryTime} onClick={() => setMilitaryTime(false)}>12-hour</button>
          <button type="button" aria-pressed={militaryTime} onClick={() => setMilitaryTime(true)}>24-hour</button>
        </div>
      </div>
      <ClockFace time={time} />
    </section>
    <div className="stiya-clock__summary">
      <div className="stiya-clock__summary-item">
        <span className="stiya-clock__tile-icon"><GlobeHemisphereWestIcon size={20} aria-hidden /></span>
        <div><small>Time zone</small><strong>{zone}</strong></div>
        {offset && <span className="stiya-clock__offset">{offset}</span>}
      </div>
      <button type="button" className="stiya-clock__summary-item" onClick={openAlarms}>
        <span className="stiya-clock__tile-icon"><AlarmIcon size={20} aria-hidden /></span>
        <span><small>Next alarm</small><strong>{nextAlarm ? formatAlarm(nextAlarm.time, militaryTime) : 'No alarm set'}</strong></span>
        <ArrowUpRightIcon size={16} aria-hidden className="stiya-clock__summary-arrow" />
      </button>
    </div>
  </>;
}

function AlarmList({ militaryTime }: { militaryTime: boolean }) {
  const alarms = useClockStore(state => state.alarms);
  const { saveAlarm, toggleAlarm, removeAlarm } = useClockStore.getState();
  const [form, setForm] = useState<{ id?: string; time: string; label: string; repeat: boolean } | null>(null);
  const [defaultHour, defaultMinute] = (form?.time ?? '07:00').split(':').map(Number);

  function edit(alarm?: Alarm) {
    setForm(alarm ? { id: alarm.id, time: alarm.time, label: alarm.label, repeat: alarm.repeat }
      : { time: '07:00', label: '', repeat: false });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const hourField = fields.get('hour');
    const minuteField = fields.get('minute');
    const period = fields.get('period');
    const label = fields.get('label');
    if (!form || typeof label !== 'string' || typeof hourField !== 'string' || typeof minuteField !== 'string') return;
    if (!/^\d{1,2}$/.test(hourField) || !/^\d{1,2}$/.test(minuteField)) return;
    const hour = Number(hourField);
    if (!militaryTime && (hour < 1 || hour > 12 || (period !== 'AM' && period !== 'PM'))) return;
    const hour24 = militaryTime ? hour : hour % 12 + (period === 'PM' ? 12 : 0);
    const time = pad(hour24) + ':' + pad(Number(minuteField));
    if (!validAlarmTime.test(time)) return;
    enableClockSound();
    saveAlarm({ time, label: label.trim(), repeat: fields.get('repeat') === 'daily' }, form.id);
    setForm(null);
  }

  return <section className="stiya-clock__section" aria-label="Alarm list">
    <div className="stiya-clock__section-head">
      <div><h2>Your alarms</h2><p>Alerts run while the Stiya desktop is open.</p></div>
      {!form && <button type="button" className="stiya-clock__button stiya-clock__button--primary" onClick={() => edit()}><PlusIcon size={17} aria-hidden /> Add alarm</button>}
    </div>
    {form && <form key={form.id ?? "new"} className="stiya-clock__alarm-form" onSubmit={submit}>
      <fieldset className="stiya-clock__alarm-time" data-format={militaryTime ? '24' : '12'}>
        <legend>Time</legend>
        <label>Hour<input name="hour" type="number" inputMode="numeric" min={militaryTime ? 0 : 1} max={militaryTime ? 23 : 12} required
          defaultValue={militaryTime ? pad(defaultHour) : defaultHour % 12 || 12} autoFocus /></label>
        <label>Minute<input name="minute" type="number" inputMode="numeric" min={0} max={59} required defaultValue={pad(defaultMinute)} /></label>
        {!militaryTime && <label>AM/PM<select name="period" defaultValue={defaultHour < 12 ? 'AM' : 'PM'}>
          <option>AM</option><option>PM</option>
        </select></label>}
      </fieldset>
      <label>Label<input name="label" defaultValue={form.label} placeholder="e.g. Wake up" maxLength={60} /></label>
      <label>Repeat<select name="repeat" defaultValue={form.repeat ? 'daily' : 'once'}>
        <option value="once">Once</option><option value="daily">Every day</option>
      </select></label>
      <div className="stiya-clock__actions">
        <button type="submit" className="stiya-clock__button stiya-clock__button--primary">Save alarm</button>
        <button type="button" className="stiya-clock__button" onClick={() => setForm(null)}>Cancel</button>
      </div>
    </form>}
    {alarms.length ? <ul className="stiya-clock__alarms">
      {[...alarms].sort((a, b) => a.time.localeCompare(b.time)).map(alarm => <li key={alarm.id} data-enabled={alarm.dueAt !== null}>
        <button type="button" className="stiya-clock__alarm-edit" onClick={() => edit(alarm)} aria-label={'Edit ' + (alarm.label || formatAlarm(alarm.time, militaryTime))}>
          <strong>{formatAlarm(alarm.time, militaryTime)}</strong>
          <span>{alarm.label || 'Alarm'} <span className="stiya-clock__separator">·</span> {alarm.repeat ? 'Every day' : 'Once'}</span>
        </button>
        <button type="button" className="stiya-clock__switch" role="switch" aria-checked={alarm.dueAt !== null}
          aria-label={(alarm.label || formatAlarm(alarm.time, militaryTime)) + ' alarm'} onClick={() => { enableClockSound(); toggleAlarm(alarm.id); }}><span /></button>
        <button type="button" className="stiya-clock__icon-button" aria-label={'Delete ' + (alarm.label || formatAlarm(alarm.time, militaryTime))}
          onClick={() => { removeAlarm(alarm.id); if (form?.id === alarm.id) setForm(null); }}><TrashIcon size={17} aria-hidden /></button>
      </li>)}
    </ul> : !form && <div className="stiya-clock__empty"><AlarmIcon size={30} aria-hidden /><h3>No alarms yet</h3><p>Add an alarm for a wake-up or reminder.</p></div>}
  </section>;
}

const timerPresets = [1, 5, 10, 25];
const timerUnits = [
  { label: 'Hours', max: 99, factor: 3600 },
  { label: 'Minutes', max: 59, factor: 60 },
  { label: 'Seconds', max: 59, factor: 1 },
];

function Countdown() {
  const timer = useClockStore(state => state.timer);
  const running = timer.endsAt !== null;
  const now = useNow(running ? 100 : 0);
  const remaining = timer.endsAt === null ? timer.remaining : Math.max(0, Math.min(timer.duration, timer.endsAt - now));
  const editable = !running && timer.remaining === timer.duration;
  const complete = !running && timer.remaining === 0;
  const [draft, setDraft] = useState(() => timeParts(timer.duration).map(Number));
  const duration = draft.reduce((total, value, index) => total + value * timerUnits[index].factor * 1000, 0);
  const showRemaining = editable ? duration : remaining;
  const parts = timeParts(Math.ceil(showRemaining / 1000) * 1000);
  const fraction = editable ? 1 : remaining / timer.duration;
  const { startTimer, pauseTimer, resetTimer } = useClockStore.getState();

  return <section className="stiya-clock__section stiya-clock__instrument" aria-label="Countdown timer">
    <div className="stiya-clock__ring" style={{ '--progress': fraction * 100 + '%' } as CSSProperties}>
      <div className="stiya-clock__ring-inner">
        <span className="stiya-clock__eyebrow">{complete ? 'Complete' : running ? 'Counting down' : editable ? 'Ready' : 'Paused'}</span>
        <div className="stiya-clock__counter">{parts.join(':')}</div>
      </div>
    </div>
    {editable && <>
      <div className="stiya-clock__presets" role="group" aria-label="Timer presets">
        {timerPresets.map(minutes => <button type="button" key={minutes} aria-pressed={duration === minutes * 60000}
          onClick={() => setDraft([0, minutes, 0])}>{minutes} min</button>)}
      </div>
      <div className="stiya-clock__duration">
        {timerUnits.map(({ label, max }, index) => <label key={label}>{label}
          <input type="number" min={0} max={max} step={1} value={draft[index]} onChange={event => {
            const value = Math.max(0, Math.min(max, Math.floor(Number(event.target.value)) || 0));
            setDraft(values => values.map((unit, i) => i === index ? value : unit));
          }} />
        </label>)}
      </div>
    </>}
    <div className="stiya-clock__actions">
      <button type="button" className="stiya-clock__button stiya-clock__button--primary" disabled={editable && duration === 0}
        onClick={() => { if (running) pauseTimer(); else { enableClockSound(); startTimer(editable ? duration : undefined); } }}>
        {running ? <PauseIcon size={18} weight="fill" aria-hidden /> : <PlayIcon size={17} weight="fill" aria-hidden />}
        {running ? 'Pause' : complete ? 'Restart' : editable ? 'Start timer' : 'Resume'}
      </button>
      <button type="button" className="stiya-clock__button" disabled={editable} onClick={() => { setDraft(timeParts(timer.duration).map(Number)); resetTimer(); }}>
        <ArrowCounterClockwiseIcon size={17} aria-hidden /> Reset
      </button>
    </div>
  </section>;
}

function Stopwatch() {
  const run = useClockStore(state => state.stopwatch);
  const running = run.startedAt !== null;
  const elapsed = elapsedTime(run, useNow(running ? 32 : 0));
  const { toggleStopwatch, resetStopwatch, lap } = useClockStore.getState();
  const [full, fraction] = formatElapsed(elapsed).split('.');

  return <section className="stiya-clock__section" aria-label="Stopwatch">
    <div className="stiya-clock__stopwatch">
      <span className="stiya-clock__eyebrow">{running ? 'Running' : elapsed ? 'Paused' : 'Ready'}</span>
      <div className="stiya-clock__counter">{full}<small>.{fraction}</small></div>
      <div className="stiya-clock__actions">
        <button type="button" className="stiya-clock__button stiya-clock__button--primary" onClick={toggleStopwatch}>
          {running ? <PauseIcon size={18} weight="fill" aria-hidden /> : <PlayIcon size={17} weight="fill" aria-hidden />}
          {running ? 'Pause' : elapsed ? 'Resume' : 'Start stopwatch'}
        </button>
        <button type="button" className="stiya-clock__button" disabled={!running} onClick={lap}><FlagIcon size={17} aria-hidden /> Lap</button>
        <button type="button" className="stiya-clock__button" disabled={!elapsed && !running} onClick={resetStopwatch}><ArrowCounterClockwiseIcon size={17} aria-hidden /> Reset</button>
      </div>
    </div>
    {!!run.laps.length && <table className="stiya-clock__laps">
      <thead><tr><th scope="col">Lap</th><th scope="col">Split</th><th scope="col">Total</th></tr></thead>
      <tbody>{run.laps.map((total, index) => <tr key={index}>
        <th scope="row">{pad(index + 1)}</th><td>{formatElapsed(total - (run.laps[index - 1] ?? 0))}</td><td>{formatElapsed(total)}</td>
      </tr>).toReversed()}</tbody>
    </table>}
  </section>;
}

export default function ClockApp() {
  const [view, setView] = useState<View>('clock');
  const militaryTime = useStiyaSettings(state => state.preferences.clock24Hours);
  const setMilitaryTime = (enabled: boolean) => useStiyaSettings.getState().update("clock24Hours", enabled);
  const current = views.find(item => item.key === view) ?? views[0];
  return <div className="stiya-clock" role="region" aria-label="Stiya Clock">
    <div className="stiya-clock__layout">
      <aside className="stiya-clock__sidebar">
        <div className="stiya-clock__brand"><span><ClockIcon size={21} weight="bold" aria-hidden /></span><strong>Clock</strong></div>
        <nav aria-label="Clock tools">
          {views.map(({ key, label, icon: Icon }) => <button key={key} type="button" aria-current={key === view ? 'page' : undefined} onClick={() => setView(key)}>
            <Icon size={19} weight={key === view ? 'bold' : 'regular'} aria-hidden /><span>{label}</span>
          </button>)}
        </nav>
      </aside>
      <main className="stiya-clock__main">
        <header className="stiya-clock__header"><h1>{current.key === 'clock' ? 'Local clock' : current.label}</h1><p>{current.description}</p></header>
        {view === 'clock' && <LocalClock openAlarms={() => setView('alarms')} militaryTime={militaryTime} setMilitaryTime={setMilitaryTime} />}
        {view === 'alarms' && <AlarmList militaryTime={militaryTime} />}
        {view === 'timer' && <Countdown />}
        {view === 'stopwatch' && <Stopwatch />}
      </main>
    </div>
  </div>;
}
