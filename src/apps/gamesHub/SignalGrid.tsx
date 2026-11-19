import { useEffect, useState } from 'react';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';

const tileCount = 16;
const roundDuration = 30_000;

function timeLeftUntil(deadline: number) {
  return Math.max(0, deadline - Date.now());
}

function shuffledBoard() {
  const tiles = Array.from({ length: tileCount }, (_, index) => index + 1);
  for (let index = tiles.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [tiles[index], tiles[other]] = [tiles[other], tiles[index]];
  }
  return tiles;
}

export default function SignalGrid() {
  const [tiles, setTiles] = useState<number[]>([]);
  const [next, setNext] = useState(1);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(roundDuration);
  const [mistake, setMistake] = useState<number | null>(null);
  const won = next > tileCount;
  const running = endsAt !== null && !won && remaining > 0;

  useEffect(() => {
    if (!running || endsAt === null) return;
    const interval = window.setInterval(() => setRemaining(timeLeftUntil(endsAt)), 100);
    return () => window.clearInterval(interval);
  }, [endsAt, running]);

  function start() {
    setTiles(shuffledBoard());
    setNext(1);
    setMistake(null);
    setRemaining(roundDuration);
    setEndsAt(Date.now() + roundDuration);
  }

  function choose(tile: number) {
    if (!running || endsAt === null) return;
    const timeLeft = timeLeftUntil(endsAt);
    setRemaining(timeLeft);
    if (timeLeft === 0) return;
    if (tile !== next) {
      setMistake(tile);
      return;
    }
    setMistake(null);
    setNext(next + 1);
  }

  return <div className="stiya-games__signal" aria-label="Signal Grid game">
    <div className="stiya-games__signal-inner">
      <div className="stiya-games__signal-stats">
        <span>Next <strong>{won ? 'Done' : next}</strong></span>
        <span>Time left <strong>{(remaining / 1000).toFixed(1)} s</strong></span>
      </div>
      <div className="stiya-games__signal-board" aria-label="Number grid">
        {(tiles.length ? tiles : Array.from({ length: tileCount }, (_, index) => index + 1)).map(tile => (
          <button type="button" key={tile} aria-label={'Tile ' + tile} data-cleared={tile < next}
            data-mistake={tile === mistake} disabled={!running || tile < next} onClick={() => choose(tile)}>{tile}</button>
        ))}
      </div>
      <p className="stiya-games__signal-status" role="status">
        {won ? 'Board cleared.' : remaining === 0 ? 'Time’s up.' : mistake ? 'Find tile ' + next + ' first.' : 'Choose the tiles from 1 to 16 in order.'}
      </p>
      <button type="button" className="stiya-media__button stiya-media__primary" onClick={start}>
        {tiles.length > 0 && <ArrowClockwiseIcon size={16} aria-hidden />}
        {running ? 'Restart round' : tiles.length ? 'Play again' : 'Start round'}
      </button>
    </div>
  </div>;
}
