export interface Game {
  id: string;
  title: string;
  summary: string;
  categories: string[];
  image: string;
  url: string;
  local?: boolean;
}

export const signalGrid: Game = {
  id: 'stiya-signal-grid',
  title: 'Signal Grid',
  summary: 'Find the numbers in order. Clear the board before the clock hits zero.',
  categories: ['Puzzle'],
  image: '',
  url: '',
  local: true,
};

const providerUrl = 'https://pub.gamezop.com/v3/games?id=5997&lang=en';
export const providerHome = 'https://www.gamezop.com/?id=5997';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

function english(value: unknown): string {
  const candidate = typeof value === 'string' ? value : record(value).en;
  return typeof candidate === 'string' ? candidate.trim() : '';
}

function providerLink(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    const trustedHost = url.hostname === 'gamezop.com' || url.hostname.endsWith('.gamezop.com');
    return url.protocol === 'https:' && trustedHost && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export async function loadCatalog(signal: AbortSignal): Promise<Game[]> {
  const response = await fetch(providerUrl, { signal });
  if (!response.ok) throw new Error('The game catalog is unavailable.');
  const data = record(await response.json());
  if (!Array.isArray(data.games)) throw new Error('The game catalog returned an invalid response.');
  const games = new Map<string, Game>();
  for (const entry of data.games) {
    const value = record(entry);
    const id = typeof value.code === 'string' ? value.code.trim() : '';
    const title = english(value.name);
    const url = providerLink(value.url);
    if (!id || id === signalGrid.id || !title || !url) continue;
    const assets = record(value.assets);
    const source = Array.isArray(value.categories) ? value.categories : record(value.categories).en;
    const categories = Array.isArray(source) ? [...new Set(source.map(english).filter(Boolean))] : [];
    games.set(id, {
      id, title, url, categories,
      summary: english(value.description),
      image: providerLink(assets.cover) || providerLink(assets.thumb) || providerLink(assets.square),
    });
  }
  if (!games.size) throw new Error('The game catalog is empty.');
  return [...games.values()];
}
