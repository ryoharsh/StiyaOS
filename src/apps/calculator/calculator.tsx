import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowsLeftRightIcon, BackspaceIcon, BinaryIcon, CalculatorIcon, ClockCounterClockwiseIcon, FunctionIcon, RulerIcon, XIcon } from '@phosphor-icons/react';
import { MediaHeader } from '../media/MediaUI';
import { bases, bitwise, convert, evaluate, formatNumber, readInteger, units, type Angle, type Base, type BitOperation } from './calculations';
import './calculator.css';

const modes = [
  { name: 'Standard', icon: CalculatorIcon },
  { name: 'Scientific', icon: FunctionIcon },
  { name: 'Programmer', icon: BinaryIcon },
  { name: 'Converter', icon: RulerIcon },
] as const;

type Mode = typeof modes[number]['name'];
type Entry = { expression: string; result: string };
type Key = { label: string; value?: string; action?: string; title?: string; style?: string };

const historyKey = 'stiya.calculator.history';
const maxHistory = 30;

function readHistory(): Entry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(historyKey) || '[]');
    if (Array.isArray(stored)) {
      return stored.filter((entry): entry is Entry =>
        typeof entry?.expression === 'string' && typeof entry?.result === 'string',
      ).slice(0, maxHistory);
    }
  } catch {
    // History remains available for the current window if storage is unavailable.
  }
  return [];
}

const keypad: Key[] = [
  { label: '%', title: 'Percent', style: 'utility' },
  { label: 'C', action: 'clear', title: 'Clear calculation', style: 'utility' },
  { label: '⌫', action: 'backspace', title: 'Backspace', style: 'utility' },
  { label: '÷', title: 'Divide', style: 'operator' },
  { label: '7' }, { label: '8' }, { label: '9' }, { label: '×', title: 'Multiply', style: 'operator' },
  { label: '4' }, { label: '5' }, { label: '6' }, { label: '−', title: 'Subtract', style: 'operator' },
  { label: '1' }, { label: '2' }, { label: '3' }, { label: '+', title: 'Add', style: 'operator' },
  { label: '±', action: 'negate', title: 'Change sign', style: 'utility' },
  { label: '0' }, { label: '.', title: 'Decimal point' },
  { label: '=', action: 'equals', title: 'Calculate', style: 'equals' },
];

const standardKeys: Key[] = [
  { label: '1/x', value: '1/(', action: 'wrap', title: 'Reciprocal' },
  { label: 'x²', value: '^2', action: 'square', title: 'Square' },
  { label: '√', value: 'sqrt(', action: 'wrap', title: 'Square root' },
  { label: 'Ans', value: 'ans', title: 'Last answer' },
];

const scientificKeys: Key[] = [
  { label: 'sin', value: 'sin(' }, { label: 'cos', value: 'cos(' }, { label: 'tan', value: 'tan(' },
  { label: 'sin⁻¹', value: 'asin(' }, { label: 'cos⁻¹', value: 'acos(' }, { label: 'tan⁻¹', value: 'atan(' },
  { label: '√', value: 'sqrt(', action: 'wrap', title: 'Square root' },
  { label: '∛', value: 'cbrt(', action: 'wrap', title: 'Cube root' },
  { label: '|x|', value: 'abs(', action: 'wrap', title: 'Absolute value' },
  { label: 'log', value: 'log(' }, { label: 'ln', value: 'ln(' }, { label: 'eˣ', value: 'exp(', title: 'Exponential' },
  { label: 'x²', value: '^2', action: 'square', title: 'Square' },
  { label: 'xʸ', value: '^', title: 'Power' }, { label: 'n!', value: '!', title: 'Factorial' },
  { label: 'π' }, { label: 'e' }, { label: 'Ans', value: 'ans', title: 'Last answer' },
  { label: '(' }, { label: ')' }, { label: 'mod', value: ' mod ', title: 'Remainder' },
];

const bitOperations: { value: BitOperation; label: string }[] = [
  { value: 'AND', label: 'AND' }, { value: 'OR', label: 'OR' }, { value: 'XOR', label: 'XOR' },
  { value: 'NOT', label: 'NOT' }, { value: '<<', label: 'Shift left' }, { value: '>>', label: 'Shift right' },
];

function Programmer() {
  const [base, setBase] = useState<Base>('DEC');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [operation, setOperation] = useState<BitOperation | ''>('');
  const a = readInteger(first, base);
  const b = readInteger(second, base);
  const requiresSecond = operation !== '' && operation !== 'NOT';
  const value = a === null ? null : !operation ? a
    : requiresSecond && b === null ? null : bitwise(a, b ?? 0, operation);

  function changeBase(nextBase: Base) {
    const radix = bases.find(item => item.name === nextBase)!.radix;
    if (a !== null) setFirst(a.toString(radix).toUpperCase());
    if (b !== null) setSecond(b.toString(radix).toUpperCase());
    setBase(nextBase);
  }

  return <section className="calc-tool" aria-label="Programmer">
    <div className="calc-tool-heading"><h2>Base conversion & bitwise</h2><p>Unsigned 32-bit integers · 0 to 4,294,967,295</p></div>
    <div className="calc-tool-fields">
      <label>Input base
        <select className="stiya-media__field" value={base} onChange={event => changeBase(event.target.value as Base)}>
          {bases.map(item => <option key={item.name} value={item.name}>{item.label} ({item.name})</option>)}
        </select>
      </label>
      <label>Operation
        <select className="stiya-media__field" value={operation} onChange={event => setOperation(event.target.value as BitOperation | '')}>
          <option value="">Convert base</option>
          {bitOperations.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label>{operation ? 'First value' : 'Value'}
        <input className="stiya-media__field" placeholder="0" value={first} maxLength={32} spellCheck={false} inputMode={base === 'HEX' ? 'text' : 'numeric'} onChange={event => setFirst(event.target.value)} aria-invalid={first.trim() !== '' && a === null} />
      </label>
      {requiresSecond && <label>{operation === '<<' || operation === '>>' ? 'Bit count' : 'Second value'}
        <input className="stiya-media__field" placeholder="0" value={second} maxLength={32} spellCheck={false} inputMode={base === 'HEX' ? 'text' : 'numeric'} onChange={event => setSecond(event.target.value)} aria-invalid={second.trim() !== '' && b === null} />
      </label>}
    </div>
    {((first.trim() && a === null) || (requiresSecond && second.trim() && b === null)) &&
      <p className="calc-error" role="status">Enter a valid unsigned 32-bit value in {base}.</p>}
    <dl className="calc-bases" aria-live="polite">
      {bases.map(item => <div key={item.name}>
        <dt>{item.name} <span>{item.label}</span></dt>
        <dd>{value === null ? '—' : value.toString(item.radix).toUpperCase()}</dd>
      </div>)}
    </dl>
  </section>;
}

function Converter() {
  const [category, setCategory] = useState('Length');
  const [source, setSource] = useState(0);
  const [destination, setDestination] = useState(1);
  const [input, setInput] = useState('1');
  const categoryUnits = units[category];
  const from = categoryUnits[source];
  const to = categoryUnits[destination];
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input.trim()) ? Number(input) : NaN;
  const converted = convert(numeric, from, to);
  const valid = Number.isFinite(numeric) && Number.isFinite(converted);

  function swap() {
    setSource(destination);
    setDestination(source);
    if (valid) setInput(String(converted));
  }

  return <section className="calc-tool" aria-label="Unit converter">
    <div className="calc-tool-heading"><h2>Unit converter</h2><p>Convert between metric, imperial, and digital units.</p></div>
    <label className="calc-category">Category
      <select className="stiya-media__field" value={category} onChange={event => {
        setCategory(event.target.value);
        setSource(0);
        setDestination(1);
      }}>
        {Object.keys(units).map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <div className="calc-convert-grid">
      <div className="calc-unit">
        <label htmlFor="calc-convert-value">From</label>
        <input id="calc-convert-value" className="stiya-media__field" value={input} maxLength={40} inputMode="decimal" onChange={event => setInput(event.target.value)} aria-invalid={input.trim() !== '' && !valid} />
        <select className="stiya-media__field" aria-label="From unit" value={source} onChange={event => setSource(Number(event.target.value))}>
          {categoryUnits.map((unit, index) => <option key={unit.symbol} value={index}>{unit.name} ({unit.symbol})</option>)}
        </select>
      </div>
      <button type="button" className="stiya-media__button calc-swap" aria-label="Swap units" title="Swap units" onClick={swap}><ArrowsLeftRightIcon size={19} /></button>
      <div className="calc-unit">
        <label htmlFor="calc-convert-output">To</label>
        <output id="calc-convert-output" htmlFor="calc-convert-value" className="calc-unit-result">{valid ? formatNumber(converted) : '—'}</output>
        <select className="stiya-media__field" aria-label="To unit" value={destination} onChange={event => setDestination(Number(event.target.value))}>
          {categoryUnits.map((unit, index) => <option key={unit.symbol} value={index}>{unit.name} ({unit.symbol})</option>)}
        </select>
      </div>
    </div>
    {input.trim() !== '' && !valid && <p className="calc-error" role="status">Enter a number within the supported range.</p>}
  </section>;
}

export default function Calculator() {
  const [mode, setMode] = useState<Mode>('Standard');
  const [expression, setExpression] = useState('');
  const [entry, setEntry] = useState<Entry | null>(null);
  const [error, setError] = useState('');
  const [angle, setAngle] = useState<Angle>('DEG');
  const [answer, setAnswer] = useState(0);
  const [memory, setMemory] = useState<number | null>(null);
  const [history, setHistory] = useState(readHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scientific = mode === 'Scientific';
  const expressionMode = mode === 'Standard' || scientific;
  const preview = useMemo(() => {
    if (entry || !expression.trim()) return null;
    try {
      return evaluate(expression, angle, answer);
    } catch {
      return null;
    }
  }, [entry, expression, angle, answer]);

  useEffect(() => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(history));
    } catch {
      // The in-memory history is still usable.
    }
  }, [history]);

  function edit(value: string) {
    setExpression(value);
    setEntry(null);
    setError('');
  }

  function calculate() {
    if (!expression.trim() || entry) return;
    try {
      const value = evaluate(expression, angle, answer);
      const next = { expression: expression.trim(), result: formatNumber(value) };
      setAnswer(value);
      setEntry(next);
      setHistory(previous => [next, ...previous].slice(0, maxHistory));
      setError('');
    } catch (failure) {
      setError(failure instanceof RangeError ? failure.message : 'Check the expression and try again.');
    }
  }

  function insert(value: string) {
    if (entry) {
      const continueResult = /^(?:[+×÷−^%!)]|mod\b)/.test(value.trim());
      edit((continueResult ? String(answer) + value : value).slice(0, 240));
      return;
    }
    const input = inputRef.current;
    const start = input?.selectionStart ?? expression.length;
    const end = input?.selectionEnd ?? start;
    edit((expression.slice(0, start) + value + expression.slice(end)).slice(0, 240));
    requestAnimationFrame(() => input?.setSelectionRange(start + value.length, start + value.length));
  }

  function press(key: Key) {
    const value = key.value ?? key.label;
    const current = entry ? String(answer) : expression;
    switch (key.action) {
      case 'equals': calculate(); return;
      case 'clear': edit(''); return;
      case 'backspace': {
        const input = inputRef.current;
        const start = input?.selectionStart ?? current.length;
        const end = input?.selectionEnd ?? start;
        const nextIndex = start === end ? Math.max(0, start - 1) : start;
        if (entry) edit(current.slice(0, -1));
        else {
          edit(current.slice(0, nextIndex) + current.slice(end));
          requestAnimationFrame(() => input?.setSelectionRange(nextIndex, nextIndex));
        }
        return;
      }
      case 'negate':
        edit(current ? (current.startsWith('−(') && current.endsWith(')') ? current.slice(2, -1) : '−(' + current + ')') : '−');
        return;
      case 'wrap':
        if (current.trim() && (entry || preview !== null)) edit(value + current + ')');
        else insert(value);
        return;
      case 'square':
        if (current.trim() && (entry || preview !== null)) edit('(' + current + ')^2');
        else insert(value);
        return;
      default: insert(value);
    }
  }

  function recall(value: string) {
    if (entry || !expression) edit(value);
    else insert(value.startsWith('-') ? '(' + value + ')' : value);
  }

  const renderKey = (key: Key) => <button type="button" key={key.label} className="calc-key" data-style={key.style} title={key.title} aria-label={key.title || key.label} onClick={() => press(key)}>
    {key.action === 'backspace' ? <BackspaceIcon size={19} /> : key.label}
  </button>;

  const currentValue = entry ? answer : preview;

  return <div className="stiya-media stiya-calculator" role="region" aria-label="Stiya Calculator">
    <MediaHeader title="Calculator" icon={CalculatorIcon} actions={
      <button type="button" className="stiya-media__button calc-history-toggle" aria-pressed={historyOpen} aria-controls="calc-history" onClick={() => setHistoryOpen(open => !open)}>
        <ClockCounterClockwiseIcon size={17} /> History
      </button>
    }>
      <nav className="stiya-media__nav calc-modes" aria-label="Calculator modes">
        {modes.map(({ name, icon: Icon }) => <button type="button" key={name} aria-current={mode === name ? 'page' : undefined} onClick={() => setMode(name)}>
          <Icon size={16} aria-hidden />{name}
        </button>)}
      </nav>
    </MediaHeader>
    <div className="calc-body" data-history={historyOpen}>
      <div className="calc-workspace stiya-media__scroll">
        {expressionMode && <section className="calc-arithmetic" aria-label={mode + ' calculator'}>
          <form className="calc-display" onSubmit={event => { event.preventDefault(); calculate(); }}>
            <div className="calc-display-top">
              <label htmlFor="calc-expression">Expression</label>
              {memory !== null && <span title={'Stored value: ' + formatNumber(memory)}>M</span>}
            </div>
            <input ref={inputRef} id="calc-expression" value={expression} placeholder="0" maxLength={240} spellCheck={false} autoComplete="off" aria-invalid={Boolean(error)}
              onChange={event => edit(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Escape') { event.preventDefault(); edit(''); }
                if (event.key === '=') { event.preventDefault(); calculate(); return; }
                const { selectionStart, selectionEnd } = event.currentTarget;
                if (entry && !event.ctrlKey && !event.metaKey && !event.altKey &&
                    selectionStart === expression.length && selectionEnd === selectionStart && /^[0-9.+*/^%-]$/.test(event.key)) {
                  event.preventDefault();
                  edit((/^[+*/^%-]$/.test(event.key) ? String(answer) : '') + event.key);
                }
              }}
            />
            {error ? <p className="calc-error" role="alert">{error}</p> :
              <output className="calc-result" htmlFor="calc-expression" aria-label="Result">{entry?.result ?? (preview === null ? (expression.trim() ? '—' : '0') : formatNumber(preview))}</output>}
          </form>
          <div className="calc-memory">
            <div className="calc-memory-keys" aria-label="Memory controls" role="group">
              <button type="button" title="Clear memory" aria-label="Clear memory" disabled={memory === null} onClick={() => setMemory(null)}>MC</button>
              <button type="button" title="Recall memory" aria-label="Recall memory" disabled={memory === null} onClick={() => memory !== null && recall(formatNumber(memory))}>MR</button>
              <button type="button" title="Store in memory" aria-label="Store in memory" disabled={currentValue === null} onClick={() => setMemory(currentValue)}>MS</button>
              <button type="button" title="Add to memory" aria-label="Add to memory" disabled={currentValue === null} onClick={() => {
                if (currentValue !== null) setMemory(value => {
                  const total = (value ?? 0) + currentValue;
                  return Number.isFinite(total) ? total : value;
                });
              }}>M+</button>
              <button type="button" title="Subtract from memory" aria-label="Subtract from memory" disabled={currentValue === null} onClick={() => {
                if (currentValue !== null) setMemory(value => {
                  const total = (value ?? 0) - currentValue;
                  return Number.isFinite(total) ? total : value;
                });
              }}>M−</button>
            </div>
            {scientific && <div className="calc-angle" role="group" aria-label="Angle units">
              <button type="button" aria-label="Degrees" aria-pressed={angle === 'DEG'} onClick={() => setAngle('DEG')}>DEG</button>
              <button type="button" aria-label="Radians" aria-pressed={angle === 'RAD'} onClick={() => setAngle('RAD')}>RAD</button>
            </div>}
          </div>
          <div className="calc-keys-layout" data-scientific={scientific}>
            <div className="calc-functions" role="group" aria-label={scientific ? 'Scientific functions' : 'Standard functions'}>
              {(scientific ? scientificKeys : standardKeys).map(renderKey)}
            </div>
            <div className="calc-keypad" role="group" aria-label="Keypad">{keypad.map(renderKey)}</div>
          </div>
        </section>}
        <div hidden={mode !== 'Programmer'}><Programmer /></div>
        <div hidden={mode !== 'Converter'}><Converter /></div>
      </div>
      {historyOpen && <aside className="calc-history" id="calc-history" aria-label="Calculation history">
        <div className="calc-history-heading">
          <h2>History</h2>
          {history.length > 0 && <button type="button" className="stiya-media__icon" onClick={() => setHistory([])}>Clear</button>}
          <button type="button" className="stiya-media__icon calc-history-close" aria-label="Close history" onClick={() => setHistoryOpen(false)}><XIcon size={16} /></button>
        </div>
        {history.length === 0 ? <div className="calc-history-empty">
          <ClockCounterClockwiseIcon size={24} aria-hidden />
          <p>No calculations yet</p><small>Results you confirm with = appear here.</small>
        </div> : <ol className="stiya-media__scroll">{history.map((item, index) => <li key={index}>
          <button type="button" title="Use this result" onClick={() => {
            if (!expressionMode) setMode('Standard');
            edit(item.result);
          }}>
            <span>{item.expression} =</span><strong>{item.result}</strong>
          </button>
        </li>)}</ol>}
      </aside>}
    </div>
  </div>;
}
