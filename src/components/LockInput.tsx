import { useRef, useState, type Dispatch, type PointerEvent, type SetStateAction } from 'react';
import type { LockMethod } from '../utils/lockSecret';

type Point = { x: number; y: number };
const dots = Array.from('123456789', (id, index) => ({
  id, x: 45 + index % 3 * 75, y: 45 + Math.floor(index / 3) * 75,
}));
const center = (id: string) => dots[Number(id) - 1];

export function LockInput({ method, value, setValue, label, setup = false, settings = false, onDraw, minimal = false }: {
  method: LockMethod; value: string; setValue: Dispatch<SetStateAction<string>>; label: string;
  setup?: boolean;
  settings?: boolean;
  minimal?: boolean;
  onDraw?: (pattern: string) => void;
}) {
  if (method === 'password') return <label className="grid gap-1">{label}
    <input className={settings ? 'stiya-media__field w-full' : setup ? 'w-full px-5 py-3 rounded-xl border border-gray-200 outline-none focus:border-amber-500 transition text-sm' : 'rounded border px-3 py-2 bg-white text-gray-900'} type="password" value={value}
      maxLength={256} onChange={e => setValue(e.target.value)} /></label>;
  return <PatternInput {...{ value, setValue, label, setup, settings, onDraw, minimal }} />;
}

function PatternInput({ value, setValue, label, setup, settings, onDraw, minimal }: {
  value: string; setValue: Dispatch<SetStateAction<string>>; label: string;
  setup: boolean; settings: boolean; minimal: boolean; onDraw?: (pattern: string) => void;
}) {
  const [tip, setTip] = useState<Point | null>(null);
  const gesture = useRef<{ id: number; path: string; previous: Point; moved: boolean } | null>(null);
  const color = setup ? 'text-amber-600' : 'text-amber-300';

  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * 240, y: (event.clientY - rect.top) / rect.height * 240 };
  }

  function trace(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    const next = point(event);
    const dx = next.x - current.previous.x;
    const dy = next.y - current.previous.y;
    const distance = Math.hypot(dx, dy);
    if (!current.moved && distance < 7) return;
    current.moved = true;
    const steps = Math.max(1, Math.ceil(distance / 8));
    for (let step = 1; step <= steps; step++) {
      const x = current.previous.x + dx * step / steps;
      const y = current.previous.y + dy * step / steps;
      const dot = dots.find(candidate => Math.hypot(candidate.x - x, candidate.y - y) < 22);
      if (dot && !current.path.includes(dot.id)) current.path += dot.id;
    }
    current.previous = next;
    setValue(current.path);
    setTip(next);
  }

  const points = [...value].map(center);
  if (tip && points.length) points.push({ ...tip, id: '' });

  return <fieldset className="text-center">
    <legend className={minimal ? 'sr-only' : 'mx-auto text-sm'}>{label}</legend>
    <div className={`relative mx-auto touch-none select-none ${settings ? 'stiya-settings__pattern' : (minimal ? 'w-[min(15rem,80vw)] aspect-square ' : 'size-52 ') + color}`}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        const dot = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.dot;
        if (!dot || (event.target as HTMLButtonElement).matches(':disabled')) return;
        gesture.current = { id: event.pointerId, path: dot, previous: point(event), moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={trace}
      onPointerUp={event => {
        const current = gesture.current;
        if (!current || current.id !== event.pointerId) return;
        trace(event);
        gesture.current = null;
        setTip(null);
        if (current.moved) onDraw?.(current.path);
        else setValue(previous => previous.includes(current.path) ? previous : previous + current.path);
      }}
      onLostPointerCapture={() => {
        if (!gesture.current) return;
        if (gesture.current.moved) setValue('');
        gesture.current = null;
        setTip(null);
      }}>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-hidden" viewBox="0 0 240 240">
        <polyline points={points.map(({ x, y }) => x + ',' + y).join(' ')}
          fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {dots.map(dot => <button key={dot.id} type="button" data-dot={dot.id}
        style={{ left: dot.x / 2.4 + '%', top: dot.y / 2.4 + '%' }}
        aria-label={'Dot ' + dot.id} aria-pressed={value.includes(dot.id)}
        onClick={event => { if (event.detail === 0) setValue(previous => previous.includes(dot.id) ? previous : previous + dot.id); }}
        className="absolute grid size-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full focus-visible:outline-2">
        <span className={`pointer-events-none rounded-full transition-all ${value.includes(dot.id) ? 'size-4 bg-current ring-4 ring-current/30' : settings ? 'size-2.5 bg-[var(--media-muted)]' : setup ? 'size-2.5 bg-gray-400' : 'size-2.5 bg-white/80'}`} />
      </button>)}
    </div>
    {!minimal && <button type="button" className="text-sm underline disabled:opacity-40" disabled={!value} onClick={() => setValue('')}>Clear pattern</button>}
  </fieldset>;
}
