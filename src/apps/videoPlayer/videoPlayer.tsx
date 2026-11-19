import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowsInCardinalIcon, ArrowsOutCardinalIcon, FastForwardIcon, FilmStripIcon, ListBulletsIcon,
  MagnifyingGlassIcon, PauseIcon, PictureInPictureIcon, PlayIcon, RepeatIcon, RepeatOnceIcon, RewindIcon,
  ShuffleIcon, SpeakerHighIcon, SpeakerSimpleSlashIcon, UploadSimpleIcon, XIcon,
} from '@phosphor-icons/react';
import { MediaHeader, MediaToast } from '../media/MediaUI';
import introVideo from '../../assets/stiya/hey.webm';

interface Clip {
  id: string;
  title: string;
  src: string;
}

const intro: Clip = { id: 'intro', title: 'Stiya intro', src: introVideo };
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(whole / 60);
  return minutes + ':' + String(whole % 60).padStart(2, '0');
}

export default function VideoPlayer({ initialFile }: { initialFile?: File }) {
  const [clips, setClips] = useState<Clip[]>([intro]);
  const [activeClip, setActiveClip] = useState(intro);
  const [search, setSearch] = useState('');
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [repeat, setRepeat] = useState<'none' | 'one' | 'all'>('none');
  const [shuffle, setShuffle] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; message: string } | null>(null);
  const player = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const media = video.current;
    const owned = urls.current;
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === player.current);
    const enterPip = () => setPip(true);
    const leavePip = () => setPip(false);
    document.addEventListener('fullscreenchange', updateFullscreen);
    media?.addEventListener('enterpictureinpicture', enterPip);
    media?.addEventListener('leavepictureinpicture', leavePip);
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreen);
      media?.removeEventListener('enterpictureinpicture', enterPip);
      media?.removeEventListener('leavepictureinpicture', leavePip);
      owned.forEach(url => URL.revokeObjectURL(url));
      owned.clear();
    };
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    const src = URL.createObjectURL(initialFile);
    const frame = requestAnimationFrame(() => {
      const clip = { id: src, src, title: initialFile.name };
      setClips(previous => [clip, ...previous]);
      setActiveClip(clip);
      if (video.current) video.current.src = src;
    });
    return () => { cancelAnimationFrame(frame); URL.revokeObjectURL(src); };
  }, [initialFile]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function playbackFailed() {
    setNotice({ type: 'error', message: 'This video could not be played.' });
  }

  function playClip(clip: Clip) {
    const media = video.current;
    if (!media) return;
    if (clip.id !== activeClip.id) {
      setActiveClip(clip);
      setCurrentTime(0);
      setDuration(0);
      media.src = clip.src;
      media.playbackRate = speed;
    } else if (media.ended) {
      media.currentTime = 0;
    }
    void media.play().catch(error => { if (error.name !== 'AbortError') playbackFailed(); });
  }

  function importClips(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    const added = files.map(file => {
      const src = URL.createObjectURL(file);
      urls.current.add(src);
      return { id: src, src, title: file.name };
    });
    setClips(previous => [...previous, ...added]);
    setSearch('');
    playClip(added[0]);
  }

  function playNext() {
    if (repeat === 'one') {
      const media = video.current;
      if (media) { media.currentTime = 0; playClip(activeClip); }
      return;
    }
    const position = clips.findIndex(clip => clip.id === activeClip.id);
    const alternatives = clips.filter(clip => clip.id !== activeClip.id);
    const next = shuffle && alternatives.length ? alternatives[Math.floor(Math.random() * alternatives.length)]
      : clips[position + 1] ?? (repeat === 'all' ? clips[0] : undefined);
    if (next) playClip(next);
  }

  function seek(time: number) {
    const media = video.current;
    if (media && duration) media.currentTime = Math.min(duration, Math.max(0, time));
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === player.current) await document.exitFullscreen();
      else await player.current?.requestFullscreen();
    } catch { setNotice({ type: 'error', message: 'Fullscreen is unavailable.' }); }
  }

  async function togglePictureInPicture() {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.current?.requestPictureInPicture();
    } catch { setNotice({ type: 'error', message: 'Picture-in-picture is unavailable for this video.' }); }
  }

  const filteredClips = clips.filter(clip => clip.title.toLowerCase().includes(search.trim().toLowerCase()));
  const RepeatButtonIcon = repeat === 'one' ? RepeatOnceIcon : RepeatIcon;

  return <div className="stiya-media stiya-video" role="region" aria-label="Stiya Video Player">
    {notice && <MediaToast notice={notice} dismiss={() => setNotice(null)} />}
    <MediaHeader title="Video Player" icon={FilmStripIcon} actions={<>
      <button type="button" className="stiya-media__icon" title="Playlist" aria-label="Playlist"
        aria-expanded={showPlaylist} onClick={() => setShowPlaylist(open => !open)}><ListBulletsIcon size={19} aria-hidden /></button>
      <button type="button" className="stiya-media__button stiya-media__primary" onClick={() => input.current?.click()}>
        <UploadSimpleIcon size={17} aria-hidden /> Open video
      </button>
    </>} />
    <input ref={input} className="hidden" type="file" accept="video/*,.mkv,.mp4,.webm,.mov,.ogv" multiple onChange={importClips} />

    <div className="stiya-video__body">
      <div className="stiya-video__player" ref={player}>
        <div className="stiya-video__stage">
          <video ref={video} src={intro.src} preload="metadata" playsInline aria-label={activeClip.title}
            onLoadedMetadata={event => { const length = event.currentTarget.duration; setDuration(Number.isFinite(length) ? length : 0); }}
            onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); playNext(); }}
            onError={playbackFailed} />
        </div>
        <section className="stiya-video__transport" aria-label="Playback controls">
          <div className="stiya-video__title"><h2 title={activeClip.title}>{activeClip.title}</h2></div>
          <div className="stiya-video__timeline">
            <span>{formatTime(currentTime)}</span>
            <input type="range" aria-label="Playback position" min={0} max={duration || 1} step="any"
              value={Math.min(currentTime, duration)} disabled={!duration} onChange={event => seek(Number(event.target.value))} />
            <span>{formatTime(duration)}</span>
          </div>
          <div className="stiya-video__controls">
            <div className="stiya-media__group">
              <button type="button" className="stiya-media__icon" aria-label="Back 10 seconds" disabled={!duration} onClick={() => seek(currentTime - 10)}><RewindIcon size={18} aria-hidden /></button>
              <button type="button" className="stiya-media__icon stiya-media__primary" aria-label={playing ? 'Pause' : 'Play'} onClick={() => playing ? video.current?.pause() : playClip(activeClip)}>
                {playing ? <PauseIcon size={18} weight="fill" aria-hidden /> : <PlayIcon size={18} weight="fill" aria-hidden />}
              </button>
              <button type="button" className="stiya-media__icon" aria-label="Forward 10 seconds" disabled={!duration} onClick={() => seek(currentTime + 10)}><FastForwardIcon size={18} aria-hidden /></button>
              <button type="button" className="stiya-media__icon" aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => {
                if (video.current) video.current.muted = !muted;
                setMuted(!muted);
              }}>{muted ? <SpeakerSimpleSlashIcon size={18} aria-hidden /> : <SpeakerHighIcon size={18} aria-hidden />}</button>
              <input className="stiya-video__volume" type="range" aria-label="Volume" min="0" max="1" step=".01" value={muted ? 0 : volume} onChange={event => {
                const value = Number(event.target.value);
                if (video.current) { video.current.volume = value; video.current.muted = value === 0; }
                setMuted(value === 0);
                setVolume(value);
              }} />
            </div>
            <div className="stiya-media__group">
              <button type="button" className="stiya-media__icon" aria-label={'Repeat: ' + repeat} title={'Repeat: ' + repeat} aria-pressed={repeat !== 'none'}
                onClick={() => setRepeat(repeat === 'none' ? 'all' : repeat === 'all' ? 'one' : 'none')}><RepeatButtonIcon size={18} aria-hidden /></button>
              <button type="button" className="stiya-media__icon" aria-label="Shuffle" title="Shuffle" aria-pressed={shuffle} onClick={() => setShuffle(!shuffle)}><ShuffleIcon size={18} aria-hidden /></button>
              <select className="stiya-media__field" aria-label="Playback speed" value={speed} onChange={event => {
                const value = Number(event.target.value);
                if (video.current) video.current.playbackRate = value;
                setSpeed(value);
              }}>{speeds.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select>
              {typeof document !== 'undefined' && document.pictureInPictureEnabled &&
                <button type="button" className="stiya-media__icon" aria-label="Picture-in-picture" aria-pressed={pip} onClick={() => void togglePictureInPicture()}><PictureInPictureIcon size={18} aria-hidden /></button>}
              <button type="button" className="stiya-media__icon" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={() => void toggleFullscreen()}>
                {fullscreen ? <ArrowsInCardinalIcon size={18} aria-hidden /> : <ArrowsOutCardinalIcon size={18} aria-hidden />}
              </button>
            </div>
          </div>
        </section>
      </div>
      {showPlaylist && <aside className="stiya-video__playlist" aria-label="Video playlist">
        <div className="stiya-video__playlist-heading"><h2>Playlist</h2><button type="button" className="stiya-media__icon" aria-label="Close playlist" onClick={() => setShowPlaylist(false)}><XIcon size={18} aria-hidden /></button></div>
        <div className="stiya-media__search">
          <MagnifyingGlassIcon size={17} aria-hidden />
          <input className="stiya-media__field" type="search" placeholder="Search videos" aria-label="Search videos" value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        <div className="stiya-media__scroll">
          {filteredClips.map(clip => <button type="button" className="stiya-video__clip" key={clip.id}
            aria-current={activeClip.id === clip.id ? 'true' : undefined} onClick={() => playClip(clip)}>
            <FilmStripIcon size={17} aria-hidden /><span>{clip.title}</span><PlayIcon size={13} aria-hidden />
          </button>)}
          {!filteredClips.length && <p className="stiya-media__empty">No videos match your search.</p>}
        </div>
      </aside>}
    </div>
  </div>;
}
