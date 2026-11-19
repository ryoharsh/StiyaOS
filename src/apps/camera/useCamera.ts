import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { cameraConstraints, photoCrop, type CameraSettings } from './cameraSettings';

type Phase = 'off' | 'starting' | 'ready' | 'error';
export interface Capture {
  id: number;
  kind: 'photo' | 'video';
  url: string;
  name: string;
}
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchSettings = MediaTrackSettings & { torch?: boolean };

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop());
}

function describeCameraError(error: unknown) {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError': return 'Allow camera access in your device or browser settings, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError': return 'No matching camera was found. Connect a camera or choose Default camera in settings.';
    case 'NotReadableError': return 'The camera could not start. Close other apps using it, then try again.';
    default: return 'Check that your camera is connected and try again.';
  }
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>, settings: CameraSettings, cameraId: string, audioId: string) {
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const pendingRecording = useRef(false);
  const photoPending = useRef(false);
  const mounted = useRef(false);
  const captureUrls = useRef(new Set<string>());
  const sequence = useRef(0);
  const countdownId = useRef<number | undefined>(undefined);
  const attempt = useRef(0);
  const torchPending = useRef(false);

  const [enabled, setEnabled] = useState(false);
  const [request, setRequest] = useState(0);
  const [phase, setPhase] = useState<Phase>('off');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraInfo, setCameraInfo] = useState<MediaTrackSettings | null>(null);
  const [hasTorch, setHasTorch] = useState(false);
  const [torch, setTorch] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [captures, setCaptures] = useState<Capture[]>([]);

  const cancelTimer = useCallback(() => {
    window.clearInterval(countdownId.current);
    countdownId.current = undefined;
    setCountdown(null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const urls = captureUrls.current;
    return () => {
      mounted.current = false;
      window.clearInterval(countdownId.current);
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== 'inactive') recorder.stop();
      }
      stopTracks(audioRef.current);
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const inputs = await navigator.mediaDevices?.enumerateDevices();
      if (mounted.current && inputs) setDevices(inputs.filter(device => device.kind === 'videoinput' || device.kind === 'audioinput'));
    } catch { /* Device names are optional before permission is granted. */ }
  }, []);

  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) return;
    void Promise.resolve().then(refreshDevices);
    media.addEventListener('devicechange', refreshDevices);
    return () => media.removeEventListener('devicechange', refreshDevices);
  }, [refreshDevices]);

  const { resolution, fps } = settings;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let track: MediaStreamTrack | undefined;
    const video = videoRef.current;
    const onEnded = () => {
      if (cancelled) return;
      setError('The camera disconnected. Reconnect it and try again.');
      setPhase('error');
      setHasTorch(false);
      setTorch(false);
      if (video) video.srcObject = null;
      cancelTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stopTracks(stream);
      streamRef.current = null;
    };

    async function acquire() {
      // React can replace the effect before the next microtask, including on a device switch.
      await Promise.resolve();
      if (cancelled) return;
      setPhase('starting');
      setError('');
      setTorch(false);
      setHasTorch(false);
      setCameraInfo(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setError('Camera access requires the Stiya desktop app or a secure browser connection.');
          setPhase('error');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia(cameraConstraints(resolution, fps, cameraId));
        if (cancelled || !video) {
          stopTracks(stream);
          return;
        }
        track = stream.getVideoTracks()[0];
        if (!track) throw new DOMException('No video track', 'NotFoundError');
        track.addEventListener('ended', onEnded);
        streamRef.current = stream;
        video.srcObject = stream;
        const capabilities = track.getCapabilities?.() as TorchCapabilities | undefined;
        setHasTorch(Boolean(capabilities?.torch));
        void refreshDevices();
        await video.play();
        if (!cancelled && track.readyState === 'live') {
          const actual = track.getSettings();
          setCameraInfo({ ...actual, width: video.videoWidth || actual.width, height: video.videoHeight || actual.height });
          setPhase('ready');
        }
      } catch (failure) {
        if (cancelled) return;
        stopTracks(stream);
        streamRef.current = null;
        if (video) video.srcObject = null;
        setError(describeCameraError(failure));
        setPhase('error');
      }
    }
    void acquire();
    return () => {
      cancelled = true;
      track?.removeEventListener('ended', onEnded);
      stopTracks(stream);
      if (streamRef.current === stream) streamRef.current = null;
      if (video?.srcObject === stream) video.srcObject = null;
    };
  }, [cameraId, cancelTimer, enabled, fps, refreshDevices, request, resolution, videoRef]);

  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    const interval = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 250);
    return () => window.clearInterval(interval);
  }, [recording]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function start() {
    setPhase('starting');
    setEnabled(true);
    setRequest(value => value + 1);
  }

  function stop() {
    attempt.current += 1;
    cancelTimer();
    setEnabled(false);
    setPhase('off');
    setPreparing(false);
    setCameraInfo(null);
    setHasTorch(false);
    setTorch(false);
  }

  function addCapture(blob: Blob, kind: Capture['kind']) {
    if (!mounted.current) return;
    const url = URL.createObjectURL(blob);
    captureUrls.current.add(url);
    const ext = kind === 'photo' ? 'jpg' : blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const capture = { id: ++sequence.current, kind, url, name: kind + '_' + stamp + '.' + ext };
    setCaptures(items => [capture, ...items]);
    setNotice(kind === 'photo' ? 'Photo captured' : 'Recording complete');
  }

  function takePhoto(zoom: number, mirror: boolean) {
    if (phase !== 'ready' || countdownId.current !== undefined || photoPending.current || recorderRef.current) return;
    const capture = () => {
      const video = videoRef.current;
      if (streamRef.current?.getVideoTracks()[0]?.readyState !== 'live' || !video?.videoWidth || !video.videoHeight) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) return;
      if (mirror) {
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
      }
      const crop = photoCrop(canvas.width, canvas.height, zoom);
      context.drawImage(video, crop.left, crop.top, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
      photoPending.current = true;
      canvas.toBlob(blob => {
        photoPending.current = false;
        if (blob) addCapture(blob, 'photo');
        else if (mounted.current) setNotice('Could not capture the photo.');
      }, 'image/jpeg', .92);
    };
    if (!settings.timer) {
      capture();
      return;
    }
    const deadline = performance.now() + settings.timer * 1000;
    setCountdown(settings.timer);
    countdownId.current = window.setInterval(() => {
      const remaining = Math.ceil((deadline - performance.now()) / 1000);
      if (remaining <= 0) {
        cancelTimer();
        capture();
      } else setCountdown(remaining);
    }, 100);
  }

  async function record() {
    const preview = streamRef.current;
    if (phase !== 'ready' || !preview || pendingRecording.current || recorderRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setNotice('Video recording is unavailable in this browser.');
      return;
    }

    const id = ++attempt.current;
    pendingRecording.current = true;
    setPreparing(true);
    setNotice('');
    let mic: MediaStream | null = null;
    try {
      if (settings.audio) {
        mic = await navigator.mediaDevices.getUserMedia({ audio: audioId ? { deviceId: { exact: audioId } } : true, video: false });
        void refreshDevices();
      }
      if (!mounted.current || id !== attempt.current || preview !== streamRef.current ||
          preview.getVideoTracks()[0]?.readyState !== 'live') {
        stopTracks(mic);
        return;
      }
      audioRef.current = mic;
      const input = new MediaStream([...preview.getVideoTracks(), ...(mic?.getAudioTracks() ?? [])]);
      const format = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(input, format ? { mimeType: format } : undefined);
      const chunks: Blob[] = [];
      let failed = false;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        failed = true;
        if (mounted.current) setNotice('Recording failed.');
      };
      recorder.onstop = () => {
        stopTracks(mic);
        audioRef.current = null;
        recorderRef.current = null;
        if (!mounted.current) return;
        setRecording(false);
        setPreparing(false);
        if (!failed && chunks.length) addCapture(new Blob(chunks, { type: recorder.mimeType || chunks[0].type }), 'video');
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setSeconds(0);
      setRecording(true);
    } catch {
      stopTracks(mic);
      audioRef.current = null;
      if (mounted.current && id === attempt.current) setNotice(settings.audio && !mic
        ? 'Microphone unavailable. Allow access or turn off microphone in settings.'
        : 'Could not start recording.');
    } finally {
      pendingRecording.current = false;
      if (mounted.current && id === attempt.current) setPreparing(false);
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      setPreparing(true);
      recorder.stop();
    }
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hasTorch || torchPending.current) return;
    torchPending.current = true;
    const requested = !torch;
    try {
      await track.applyConstraints({ advanced: [{ torch: requested } as MediaTrackConstraintSet] });
      if (mounted.current && track === streamRef.current?.getVideoTracks()[0]) {
        const applied = (track.getSettings() as TorchSettings).torch;
        setTorch(applied ?? requested);
        if (applied !== undefined && applied !== requested) setNotice('This camera could not change its torch.');
      }
    } catch {
      if (mounted.current) setNotice('This camera could not change its torch.');
    } finally {
      torchPending.current = false;
    }
  }

  function removeCapture(item: Capture) {
    URL.revokeObjectURL(item.url);
    captureUrls.current.delete(item.url);
    setCaptures(items => items.filter(capture => capture.id !== item.id));
  }

  return {
    phase, error, notice, devices, cameraInfo, torch, hasTorch, toggleTorch, start, stop,
    countdown, cancelTimer, takePhoto, record, stopRecording, recording, preparing, seconds, captures, removeCapture,
  };
}
