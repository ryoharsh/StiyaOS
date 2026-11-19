import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  CameraIcon, DownloadSimpleIcon, GearSixIcon, GridFourIcon, ImagesIcon, LightningIcon,
  MicrophoneIcon, MicrophoneSlashIcon, PowerIcon, TimerIcon, VideoCameraIcon, XIcon,
} from '@phosphor-icons/react';
import { frameRates, readSettings, resolutions, saveSettings, timers, type CameraSettings } from './cameraSettings';
import { useCamera, type Capture } from './useCamera';
import './camera.css';

function formatTime(seconds: number) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

export default function CameraApp() {
  const [settings, setSettings] = useState(readSettings);
  const [cameraId, setCameraId] = useState('');
  const [audioId, setAudioId] = useState('');
  const [mode, setMode] = useState<Capture['kind']>('photo');
  const [zoom, setZoom] = useState(1);
  const [panel, setPanel] = useState<'settings' | 'captures' | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const camera = useCamera(videoRef, settings, cameraId, audioId);
  const videoInputs = camera.devices.filter(device => device.kind === 'videoinput');
  const audioInputs = camera.devices.filter(device => device.kind === 'audioinput');
  const closePanel = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const ready = camera.phase === 'ready';
  const busy = camera.recording || camera.preparing || camera.countdown !== null;
  const photoMode = mode === 'photo';
  const recent = camera.captures[0];
  const preview = camera.captures.find(capture => capture.id === selected);
  const { width, height, frameRate } = camera.cameraInfo ?? {};
  const ratio = width && height ? width / height : 16 / 9;

  useEffect(() => { saveSettings(settings); }, [settings]);
  useEffect(() => { if (panel) closePanel.current?.focus(); }, [panel]);

  function update<K extends keyof CameraSettings>(key: K, value: CameraSettings[K]) {
    setSettings(current => ({ ...current, [key]: value }));
  }

  function showPanel(next: 'settings' | 'captures', trigger: HTMLElement) {
    previousFocus.current = trigger;
    setSelected(null);
    setPanel(next);
  }

  function dismissPanel() {
    setPanel(null);
    setSelected(null);
    previousFocus.current?.focus();
  }

  function shutter() {
    if (camera.preparing || camera.countdown !== null) return;
    if (camera.recording) camera.stopRecording();
    else if (photoMode) camera.takePhoto(zoom, settings.mirror);
    else void camera.record();
  }

  function download(capture: Capture) {
    const link = document.createElement('a');
    link.href = capture.url;
    link.download = capture.name;
    link.click();
  }

  const shutterLabel = camera.recording ? 'Stop recording' : photoMode ? 'Take photo' : 'Start recording';

  return (
    <section className="stiya-camera" aria-label="Stiya Camera" onKeyDown={event => {
      if (event.key !== 'Escape') return;
      if (panel) dismissPanel();
      else if (camera.countdown !== null) camera.cancelTimer();
      else return;
      event.stopPropagation();
    }}>
      <header className="stiya-camera__toolbar">
        <div className="stiya-camera__tools">
          <button type="button" aria-label="Grid lines" title="Grid lines" aria-pressed={settings.grid} onClick={() => update('grid', !settings.grid)}>
            <GridFourIcon size={18} aria-hidden />
          </button>
          {camera.hasTorch && (
            <button type="button" aria-label="Torch" title="Torch" aria-pressed={camera.torch} onClick={() => void camera.toggleTorch()}>
              <LightningIcon size={18} weight={camera.torch ? 'fill' : 'regular'} aria-hidden />
            </button>
          )}
          <button type="button" aria-label="Camera settings" title="Camera settings" aria-expanded={panel === 'settings'} onClick={event => showPanel('settings', event.currentTarget)}>
            <GearSixIcon size={19} aria-hidden />
          </button>
        </div>
        {ready && <span className="stiya-camera__status">
          <span className="stiya-camera__live" aria-hidden />
          {width && height ? width + ' × ' + height + (frameRate ? ' · ' + Math.round(frameRate) + ' fps' : '') : 'Camera on'}
        </span>}
        {(camera.phase === 'ready' || camera.phase === 'starting') && (
          <button type="button" className="stiya-camera__power" aria-label="Turn off camera" disabled={camera.recording || camera.preparing} onClick={camera.stop}>
            <PowerIcon size={17} aria-hidden /><span>Turn off</span>
          </button>
        )}
      </header>

      <div className="stiya-camera__stage" data-live={ready}>
        <div className="stiya-camera__frame" style={{ '--camera-ratio': ratio } as CSSProperties} data-visible={ready} aria-hidden={!ready}>
          <video ref={videoRef} autoPlay playsInline muted aria-label="Live camera preview" style={{
            transform: photoMode ? 'scale(' + zoom + ') scaleX(' + (settings.mirror ? -1 : 1) + ')' : undefined,
          }} />
          {settings.grid && <div className="stiya-camera__grid" aria-hidden><i /><i /><i /><i /></div>}
        </div>
        {!ready && (
          <div className="stiya-camera__empty" role={camera.phase === 'error' ? 'status' : undefined}>
            <span className="stiya-camera__mark"><CameraIcon size={29} weight="light" aria-hidden /></span>
            <h2>{camera.phase === 'error' ? 'Camera unavailable' : camera.phase === 'starting' ? 'Starting camera…' : 'Camera is off'}</h2>
            {camera.phase === 'error' && <p>{camera.error}</p>}
            {camera.phase !== 'starting' && <button type="button" className="stiya-camera__primary" onClick={camera.start}>
              {camera.phase === 'error' ? 'Try again' : 'Enable camera'}
            </button>}
          </div>
        )}
        {ready && camera.recording && <output className="stiya-camera__recording" aria-label="Recording elapsed time">
          <span aria-hidden /> {formatTime(camera.seconds)}
        </output>}
        {camera.countdown !== null && (
          <div className="stiya-camera__countdown">
            <strong role="status">{camera.countdown}</strong>
            <button type="button" onClick={camera.cancelTimer}>Cancel timer</button>
          </div>
        )}
        {camera.notice && <p className="stiya-camera__notice" role="status">{camera.notice}</p>}
      </div>

      <footer className="stiya-camera__footer">
        <div className="stiya-camera__footer-side">
          <button type="button" className="stiya-camera__gallery" aria-label={'Captures (' + camera.captures.length + ')'} title="Captures"
            aria-expanded={panel === 'captures'} onClick={event => showPanel('captures', event.currentTarget)}>
            {recent?.kind === 'photo' ? <img alt="" src={recent.url} /> : recent ? <VideoCameraIcon size={22} aria-hidden /> : <ImagesIcon size={22} aria-hidden />}
          </button>
        </div>
        <div className="stiya-camera__capture">
          <div className="stiya-camera__modes" aria-label="Capture mode">
            <button type="button" aria-pressed={photoMode} disabled={busy} onClick={() => setMode('photo')}>Photo</button>
            <button type="button" aria-pressed={!photoMode} disabled={busy} onClick={() => setMode('video')}>Video</button>
          </div>
          <button type="button" className="stiya-camera__shutter" aria-label={shutterLabel} title={shutterLabel}
            data-video={!photoMode} data-recording={camera.recording}
            disabled={camera.preparing || camera.countdown !== null || (!ready && !camera.recording)} onClick={shutter}>
            <span aria-hidden />
          </button>
        </div>
        <div className="stiya-camera__footer-side stiya-camera__footer-options">
          {photoMode && <>
            {ready && <div className="stiya-camera__zoom" aria-label="Photo zoom">
              {[1, 1.5, 2, 3, 4].map(value => (
                <button type="button" key={value} disabled={busy} aria-pressed={zoom === value} onClick={() => setZoom(value)}>{value}×</button>
              ))}
            </div>}
            <button type="button" className="stiya-camera__utility" aria-label={'Self-timer: ' + (settings.timer ? settings.timer + ' seconds' : 'off')}
              title="Change self-timer" disabled={busy} onClick={() => update('timer', timers[(timers.indexOf(settings.timer) + 1) % timers.length])}>
              <TimerIcon size={18} aria-hidden /> <span>{settings.timer ? settings.timer + 's' : 'Off'}</span>
            </button>
          </>}
          {!photoMode && (
            <button type="button" className="stiya-camera__utility" aria-label="Recording microphone" aria-pressed={settings.audio}
              title={settings.audio ? 'Mute microphone for recordings' : 'Include microphone in recordings'}
              disabled={busy} onClick={() => update('audio', !settings.audio)}>
              {settings.audio ? <MicrophoneIcon size={18} aria-hidden /> : <MicrophoneSlashIcon size={18} aria-hidden />}
              <span>{settings.audio ? 'Mic on' : 'Mic off'}</span>
            </button>
          )}
        </div>
      </footer>

      {panel && (
        <div className="stiya-camera__overlay">
          <div className="stiya-camera__scrim" onPointerDown={dismissPanel} aria-hidden />
          <section className="stiya-camera__panel" aria-label={panel === 'settings' ? 'Camera settings panel' : 'Capture gallery'}>
            <header>
              <h2>{panel === 'settings' ? 'Camera settings' : 'Captures'}</h2>
              <button ref={closePanel} type="button" aria-label="Close camera panel" onClick={dismissPanel}><XIcon size={18} aria-hidden /></button>
            </header>
            <div className="stiya-camera__panel-body">
              {panel === 'settings' ? (
                <>
                  <fieldset disabled={busy}>
                    <label>Camera
                      <select value={cameraId} onChange={event => { setCameraId(event.target.value); setZoom(1); }}>
                        <option value="">Default camera</option>
                        {cameraId && !videoInputs.some(device => device.deviceId === cameraId) && <option value={cameraId}>Disconnected camera</option>}
                        {videoInputs.filter(device => device.deviceId).map((device, index) => (
                          <option key={device.deviceId} value={device.deviceId}>{device.label || 'Camera ' + (index + 1)}</option>
                        ))}
                      </select>
                    </label>
                    <div className="stiya-camera__settings-row">
                      <label>Resolution
                        <select value={settings.resolution} onChange={event => update('resolution', event.target.value as CameraSettings['resolution'])}>
                          {Object.keys(resolutions).map(value => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                      <label>Frame rate
                        <select value={settings.fps} onChange={event => update('fps', Number(event.target.value) as CameraSettings['fps'])}>
                          {frameRates.map(value => <option value={value} key={value}>{value} fps</option>)}
                        </select>
                      </label>
                    </div>
                    <label>Photo timer
                      <select value={settings.timer} onChange={event => update('timer', Number(event.target.value) as CameraSettings['timer'])}>
                        {timers.map(value => <option value={value} key={value}>{value ? value + ' seconds' : 'Off'}</option>)}
                      </select>
                    </label>
                    <label className="stiya-camera__checkbox"><input type="checkbox" checked={settings.audio} onChange={event => update('audio', event.target.checked)} /> Microphone for video</label>
                    {settings.audio && <label>Microphone
                      <select value={audioId} onChange={event => setAudioId(event.target.value)}>
                        <option value="">Default microphone</option>
                        {audioId && !audioInputs.some(device => device.deviceId === audioId) && <option value={audioId}>Disconnected microphone</option>}
                        {audioInputs.filter(device => device.deviceId).map((device, index) => (
                          <option key={device.deviceId} value={device.deviceId}>{device.label || 'Microphone ' + (index + 1)}</option>
                        ))}
                      </select>
                    </label>}
                    <label className="stiya-camera__checkbox"><input type="checkbox" checked={settings.mirror} onChange={event => update('mirror', event.target.checked)} /> Mirror photos</label>
                  </fieldset>
                  <label className="stiya-camera__checkbox"><input type="checkbox" checked={settings.grid} onChange={event => update('grid', event.target.checked)} /> Grid lines</label>
                </>
              ) : preview ? (
                <>
                  <button type="button" className="stiya-camera__text-button" onClick={() => setSelected(null)}>Back to captures</button>
                  {preview.kind === 'photo' ? <img className="stiya-camera__review" src={preview.url} alt="Captured photo" />
                    : <video className="stiya-camera__review" src={preview.url} controls playsInline aria-label="Captured video" />}
                  <div className="stiya-camera__review-actions">
                    <button type="button" className="stiya-camera__primary" onClick={() => download(preview)}><DownloadSimpleIcon size={17} aria-hidden /> Download</button>
                    <button type="button" className="stiya-camera__text-button" onClick={() => {
                      if (window.confirm('Remove this capture from the camera session?')) {
                        camera.removeCapture(preview);
                        setSelected(null);
                      }
                    }}>Remove</button>
                  </div>
                </>
              ) : camera.captures.length ? (
                <>
                  <p className="stiya-camera__hint">Download captures you want to keep before closing Camera.</p>
                  <div className="stiya-camera__capture-list">
                    {camera.captures.map((capture, index) => (
                      <button type="button" key={capture.id} onClick={() => setSelected(capture.id)} aria-label={'Review ' + capture.kind + ' ' + (camera.captures.length - index)}>
                        {capture.kind === 'photo' ? <img src={capture.url} alt="" /> : <VideoCameraIcon size={26} aria-hidden />}
                        <span>{capture.kind === 'photo' ? 'Photo' : 'Video'}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : <p className="stiya-camera__hint">No captures yet.</p>}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
