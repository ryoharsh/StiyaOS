import { parse } from 'mathjs/number';
import { type ConstantNode, type FunctionNode, type MathNode, type OperatorNode, type ParenthesisNode, type SymbolNode } from 'mathjs';

export type Angle = 'DEG' | 'RAD';

const operations: Record<string, (...values: number[]) => number> = {
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => a / b,
  mod: (a, b) => a % b,
  ctranspose: a => a / 100,
  pow: Math.pow,
  unaryPlus: a => a,
  unaryMinus: a => -a,
  factorial: a => {
    if (!Number.isInteger(a) || a < 0 || a > 170) return NaN;
    let value = 1;
    for (let factor = 2; factor <= a; factor++) value *= factor;
    return value;
  },
};

export function evaluate(expression: string, angle: Angle, answer: number): number {
  if (expression.length > 240 || !expression.trim()) throw new Error('Enter a calculation.');
  if (expression.includes("'")) throw new Error('Unsupported expression.');
  // A postfix parser token keeps percentages unambiguous before an addition or subtraction.
  const normalized = expression.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll('π', ' pi ').replaceAll('%', "'");

  const radians = angle === 'DEG' ? Math.PI / 180 : 1;
  const functions: Record<string, (value: number) => number> = {
    sin: a => Math.sin(a * radians),
    cos: a => Math.cos(a * radians),
    tan: a => Math.abs(Math.cos(a * radians)) < 1e-15 ? NaN : Math.tan(a * radians),
    asin: a => Math.asin(a) / radians,
    acos: a => Math.acos(a) / radians,
    atan: a => Math.atan(a) / radians,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    log: Math.log10,
    ln: Math.log,
    abs: Math.abs,
    exp: Math.exp,
  };

  function compute(node: MathNode): number {
    const value = read(node);
    if (!Number.isFinite(value)) throw new RangeError('Result is undefined or out of range.');
    return value;
  }

  function read(node: MathNode): number {
    switch (node.type) {
      case 'ConstantNode': {
        const { value } = node as ConstantNode;
        if (typeof value === 'number') return value;
        break;
      }
      case 'ParenthesisNode':
        return compute((node as ParenthesisNode).content);
      case 'SymbolNode': {
        const { name } = node as SymbolNode;
        if (name === 'pi') return Math.PI;
        if (name === 'e') return Math.E;
        if (name === 'ans') return answer;
        break;
      }
      case 'OperatorNode': {
        const { fn, args } = node as OperatorNode;
        if (Object.hasOwn(operations, fn)) {
          const values = args.map(compute);
          if ((fn === 'add' || fn === 'subtract') && isPercentage(args[1])) values[1] *= values[0];
          return operations[fn](...values);
        }
        break;
      }
      case 'FunctionNode': {
        const { fn, args } = node as FunctionNode;
        const name = (fn as SymbolNode).name;
        if (fn.type === 'SymbolNode' && args.length === 1 && Object.hasOwn(functions, name)) {
          return functions[name](compute(args[0]));
        }
        break;
      }
    }
    throw new Error('Unsupported expression.');
  }

  // The parser builds syntax nodes only. Evaluation stays within the numeric operations above.
  return compute(parse(normalized));
}

function isPercentage(node: MathNode): boolean {
  if (node.type !== 'OperatorNode') return false;
  const { fn, args } = node as OperatorNode;
  return fn === 'ctranspose' || ((fn === 'unaryPlus' || fn === 'unaryMinus') && isPercentage(args[0]));
}

export function formatNumber(value: number): string {
  return String(Number(value.toPrecision(15)));
}

export const bases = [
  { name: 'DEC', label: 'Decimal', radix: 10, digits: /^[0-9]+$/ },
  { name: 'HEX', label: 'Hexadecimal', radix: 16, digits: /^[0-9a-f]+$/i },
  { name: 'OCT', label: 'Octal', radix: 8, digits: /^[0-7]+$/ },
  { name: 'BIN', label: 'Binary', radix: 2, digits: /^[01]+$/ },
] as const;

export type Base = typeof bases[number]['name'];
export type BitOperation = 'AND' | 'OR' | 'XOR' | 'NOT' | '<<' | '>>';

export function readInteger(input: string, base: Base): number | null {
  const { digits, radix } = bases.find(item => item.name === base)!;
  if (!digits.test(input.trim())) return null;
  const value = parseInt(input, radix);
  return value <= 0xffffffff ? value : null;
}

export function bitwise(a: number, b: number, operation: BitOperation): number {
  switch (operation) {
    case 'AND': return (a & b) >>> 0;
    case 'OR': return (a | b) >>> 0;
    case 'XOR': return (a ^ b) >>> 0;
    case 'NOT': return (~a) >>> 0;
    case '<<': return b >= 32 ? 0 : (a << b) >>> 0;
    case '>>': return b >= 32 ? 0 : a >>> b;
  }
}

type Unit = { name: string; symbol: string; scale: number; offset?: number };

export const units: Record<string, Unit[]> = {
  Length: [
    { name: 'Meters', symbol: 'm', scale: 1 }, { name: 'Kilometers', symbol: 'km', scale: 1000 },
    { name: 'Centimeters', symbol: 'cm', scale: 0.01 }, { name: 'Millimeters', symbol: 'mm', scale: 0.001 },
    { name: 'Miles', symbol: 'mi', scale: 1609.344 }, { name: 'Yards', symbol: 'yd', scale: 0.9144 },
    { name: 'Feet', symbol: 'ft', scale: 0.3048 }, { name: 'Inches', symbol: 'in', scale: 0.0254 },
  ],
  Mass: [
    { name: 'Kilograms', symbol: 'kg', scale: 1 }, { name: 'Grams', symbol: 'g', scale: 0.001 },
    { name: 'Milligrams', symbol: 'mg', scale: 0.000001 }, { name: 'Pounds', symbol: 'lb', scale: 0.45359237 },
    { name: 'Ounces', symbol: 'oz', scale: 0.028349523125 },
  ],
  Temperature: [
    { name: 'Celsius', symbol: '°C', scale: 1, offset: 273.15 },
    { name: 'Fahrenheit', symbol: '°F', scale: 5 / 9, offset: 459.67 },
    { name: 'Kelvin', symbol: 'K', scale: 1 },
  ],
  Volume: [
    { name: 'Liters', symbol: 'L', scale: 1 }, { name: 'Milliliters', symbol: 'mL', scale: 0.001 },
    { name: 'US gallons', symbol: 'gal', scale: 3.785411784 }, { name: 'US cups', symbol: 'cup', scale: 0.2365882365 },
  ],
  Speed: [
    { name: 'Kilometers per hour', symbol: 'km/h', scale: 1 }, { name: 'Miles per hour', symbol: 'mph', scale: 1.609344 },
    { name: 'Meters per second', symbol: 'm/s', scale: 3.6 },
  ],
  Time: [
    { name: 'Seconds', symbol: 's', scale: 1 }, { name: 'Minutes', symbol: 'min', scale: 60 },
    { name: 'Hours', symbol: 'h', scale: 3600 }, { name: 'Days', symbol: 'd', scale: 86400 },
  ],
  Data: [
    { name: 'Bytes', symbol: 'B', scale: 1 }, { name: 'Kilobytes', symbol: 'KB', scale: 1000 },
    { name: 'Megabytes', symbol: 'MB', scale: 1e6 }, { name: 'Gigabytes', symbol: 'GB', scale: 1e9 },
    { name: 'Kibibytes', symbol: 'KiB', scale: 1024 }, { name: 'Mebibytes', symbol: 'MiB', scale: 1024 ** 2 },
    { name: 'Gibibytes', symbol: 'GiB', scale: 1024 ** 3 },
  ],
};

export function convert(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  if (from.offset !== undefined || to.offset !== undefined) {
    // Convert via Celsius to avoid subtracting two large Kelvin values near zero.
    const celsius = from.symbol === '°F' ? (value - 32) * 5 / 9 : from.symbol === 'K' ? value - 273.15 : value;
    if (to.symbol === '°F') return celsius * 9 / 5 + 32;
    return to.symbol === 'K' ? celsius + 273.15 : celsius;
  }
  return value * (from.scale / to.scale);
}
