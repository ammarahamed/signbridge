'use client';

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Camera, CameraOff, Loader2, Aperture, Square, Trash2, Download, Copy, Check,
  FlipHorizontal2, ShieldCheck, ClipboardList, Video, PackageCheck, Circle,
  Keyboard, FileJson, Clock, Hand,
} from 'lucide-react';
import { Landmark, SignPose, SignSequence } from '@/lib/signs/types';
import { SignStage } from '@/components/hand/SignStage';
import { drawHand } from '@/lib/hand/renderer';
import { normalizeHand } from '@/lib/scoring/letter-model';
import { expectHands, loadTracker, toLandmarks, type HandTracker } from '@/lib/tracking';

/** One frame, as it is saved. */
const toPose = (l: Live): Omit<SignPose, 'timestamp'> =>
  l.second ? { landmarks: l.main, secondHandLandmarks: l.second, handedness: 'both' } : { landmarks: l.main, handedness: 'right' };

const RECORD_SAMPLE_MS = 130;
const RECORD_MAX_MS = 3000;
const SNAP_GAP_MS = 400;

// Tracker output → the space used by sign-data.ts (wrist at origin, y up, z
// toward the viewer, average bone length 1).
function toReferenceSpace(raw: Landmark[], aspect: number, mirror: boolean): Landmark[] {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return normalizeHand(raw, aspect).map(([x, y, z]) => [round(mirror ? -x : x), round(y), round(-z)] as Landmark);
}

interface Live { main: Landmark[]; second?: Landmark[] }
/**
 * Two hands → the space used by two-handed.ts: as the signer sees them, right hand
 * first, left wrist at the origin. Left-handed signers turn Mirror off to swap over.
 */
function toPairSpace(right: Landmark[], left: Landmark[], aspect: number, mirror: boolean): Live {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const bones = (h: Landmark[]) => {
    const at = (i: number) => h[i].map((v, k) => (k === 1 ? v : v * aspect));
    let s = 0;
    for (let f = 0; f < 5; f++) for (let k = 0; k < 4; k++) { const a = at(k ? f * 4 + k : 0), b = at(f * 4 + k + 1); s += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
    return s / 20;
  };
  const s = (bones(right) + bones(left)) / 2 || 1, side = mirror ? 1 : -1;
  const [main, second] = mirror ? [right, left] : [left, right], [ox, oy] = second[0];
  const move = (h: Landmark[]) => h.map(([x, y, z]) => [round((-side * (x - ox) * aspect) / s), round(-(y - oy) / s), round((z * aspect) / s)] as Landmark);
  return { main: move(main), second: move(second) };
}

function LiveHand({ hands }: { hands: Live }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawHand(ref.current, hands.main, { second: hands.second }); }, [hands]);
  return <canvas ref={ref} width={640} height={480} className="h-full w-full bg-stage" role="img" aria-label="Your tracked hand" />;
}

function StepBadge({ n, done, active }: { n: number; done: boolean; active: boolean }) {
  return (
    <span
      className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold shrink-0 transition-colors ${
        done
          ? 'bg-[#1dda63] text-[#072012]'
          : active
            ? 'bg-[#1dda63]/15 text-[#1dda63] ring-1 ring-[#1dda63]/40'
            : 'bg-white/[0.06] text-gray-500'
      }`}
    >
      {done ? <Check className="w-4 h-4" /> : n}
    </span>
  );
}

export default function CapturePage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<HandTracker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number | null>(null);
  const liveRef = useRef<Live | null>(null); // latest transformed frame
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef(0);
  const mirrorRef = useRef(true);

  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handVisible, setHandVisible] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const [mirror, setMirror] = useState(true);
  const [recording, setRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recordElapsed, setRecordElapsed] = useState(0);
  const [snapFlash, setSnapFlash] = useState(false);
  const [poses, setPoses] = useState<SignPose[]>([]);
  const [copied, setCopied] = useState(false);

  const [gloss, setGloss] = useState('');
  const [language, setLanguage] = useState('asl');
  const [category, setCategory] = useState('alphabet');
  const [description, setDescription] = useState('');
  const [mnemonic, setMnemonic] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');

  useEffect(() => { mirrorRef.current = mirror; }, [mirror]);

  const stopCamera = useCallback(() => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setIsActive(false);
    setRecording(false);
    setCountdown(null);
    setHandVisible(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const drawOverlay = useCallback((found: Landmark[][]) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const connections: [number, number][] = [
      [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],
      [0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],
      [0,17],[17,18],[18,19],[19,20],[5,9],[9,13],[13,17],
    ];
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1dda63';
    for (const raw of found) {
    for (const [a, b] of connections) {
      ctx.beginPath();
      ctx.moveTo(raw[a][0] * canvas.width, raw[a][1] * canvas.height);
      ctx.lineTo(raw[b][0] * canvas.width, raw[b][1] * canvas.height);
      ctx.stroke();
    }
    ctx.fillStyle = '#1dda63';
    for (const [x, y] of raw) {
      ctx.beginPath();
      ctx.arc(x * canvas.width, y * canvas.height, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    }
  }, []);

  const detect = useCallback(function tick() {
    const video = videoRef.current;
    if (!landmarkerRef.current || !video || !video.videoWidth) {
      animRef.current = requestAnimationFrame(tick);
      return;
    }
    const results = landmarkerRef.current.detectForVideo(video, performance.now());
    if (results.landmarks && results.landmarks.length > 0) {
      const found = results.landmarks.map(toLandmarks), aspect = video.videoWidth / video.videoHeight;
      let transformed: Live;
      if (found.length > 1) {
        // Trust the tracker's sides when they differ. If not, the right hand is on the left of the picture.
        const [a, b] = results.handedness.map(h => h[0]?.categoryName);
        const first = a !== b ? a === 'Right' : found[0][0][0] < found[1][0][0];
        transformed = toPairSpace(found[first ? 0 : 1], found[first ? 1 : 0], aspect, mirrorRef.current);
      } else transformed = { main: toReferenceSpace(found[0], aspect, mirrorRef.current) };
      liveRef.current = transformed;
      setLive(transformed);
      setHandVisible(true);
      drawOverlay(found);
    } else {
      liveRef.current = null;
      setHandVisible(false);
      drawOverlay([]);
    }
    animRef.current = requestAnimationFrame(tick);
  }, [drawOverlay]);

  const startCamera = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      landmarkerRef.current = await loadTracker();
      await expectHands(2);
      setIsActive(true);
      setIsLoading(false);
      detect();
    } catch (err) {
      setIsLoading(false);
      stopCamera();
      setError((err as Error).name === 'NotAllowedError'
        ? 'Camera access denied. Please allow camera access to capture signs.'
        : 'Failed to start the camera or hand-tracking model.');
    }
  }, [detect, stopCamera]);

  const snapPose = useCallback(() => {
    const frame = liveRef.current;
    if (!frame) return;
    setSnapFlash(true);
    setTimeout(() => setSnapFlash(false), 180);
    setPoses(prev => [
      ...prev,
      {
        ...toPose(frame),
        timestamp: prev.length === 0 ? 0 : prev[prev.length - 1].timestamp + SNAP_GAP_MS,
      },
    ]);
  }, []);

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
    setRecording(false);
    setRecordElapsed(0);
  }, []);

  const beginSampling = useCallback(() => {
    setPoses([]);
    setRecording(true);
    setRecordElapsed(0);
    recordStartRef.current = performance.now();
    recordTimerRef.current = setInterval(() => {
      const elapsed = Math.round(performance.now() - recordStartRef.current);
      setRecordElapsed(elapsed);
      const frame = liveRef.current;
      if (frame) {
        setPoses(prev => [...prev, { ...toPose(frame), timestamp: elapsed }]);
      }
      if (elapsed >= RECORD_MAX_MS) stopRecording();
    }, RECORD_SAMPLE_MS);
  }, [stopRecording]);

  // 3-2-1 countdown so you can get your hand into the starting position.
  const startRecording = useCallback(() => {
    if (!liveRef.current || recording || countdown !== null) return;
    setCountdown(3);
    countdownTimerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
          beginSampling();
          return null;
        }
        return prev - 1;
      });
    }, 800);
  }, [recording, countdown, beginSampling]);

  // Spacebar = snap, when the camera is live and you're not typing in a field.
  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && !recording && countdown === null) {
        e.preventDefault();
        snapPose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isActive, recording, countdown, snapPose]);

  const removePose = (idx: number) => setPoses(prev => prev.filter((_, i) => i !== idx));
  const clearPoses = () => setPoses([]);

  const draft: SignSequence | null = useMemo(() => {
    if (poses.length === 0) return null;
    // In a two-handed sign, leave out moments where the camera lost one hand.
    const twoHanded = poses.filter(p => p.secondHandLandmarks).length * 2 > poses.length;
    const kept = poses.filter(p => !!p.secondHandLandmarks === twoHanded);
    const slug = gloss.trim().toLowerCase().replace(/[^a-z0-9]+/g, '') || 'untitled';
    return {
      id: `${language}-${slug}`,
      gloss: gloss.trim().toUpperCase() || 'UNTITLED',
      language,
      category,
      description: description.trim() || `${language.toUpperCase()} sign for ${gloss.trim() || '…'}`,
      ...(mnemonic.trim() ? { mnemonic: mnemonic.trim() } : {}),
      difficulty,
      twoHanded,
      duration: kept[kept.length - 1].timestamp,
      poses: kept,
    };
  }, [poses, gloss, language, category, description, mnemonic, difficulty]);

  const exportJson = useMemo(() => (draft ? JSON.stringify(draft, null, 2) : ''), [draft]);

  const copyJson = async () => {
    if (!exportJson) return;
    try {
      await navigator.clipboard.writeText(exportJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const downloadJson = () => {
    if (!draft) return;
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const detailsDone = gloss.trim().length > 0;
  const captureDone = poses.length > 0;

  const steps = [
    { n: 1, icon: ClipboardList, title: 'Describe', done: detailsDone, active: !detailsDone },
    { n: 2, icon: Video, title: 'Capture', done: captureDone, active: detailsDone && !captureDone },
    { n: 3, icon: PackageCheck, title: 'Review & export', done: false, active: captureDone },
  ];

  return (
    <div className="wrap py-6 lg:py-10">
      {/* ── Header ─────────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Record a sign</h1>
            <p className="text-gray-400 mt-3 max-w-2xl">
              Help us build accurate sign data. Sign in front of your camera, capture the hand
              landmarks, check the playback, then send us the file.
            </p>
          </div>
          <div className="inline-flex items-start gap-2.5 rounded-2xl border border-[#1dda63]/25 bg-[#1dda63]/[0.05] px-4 py-3 text-sm text-gray-300 max-w-sm shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#1dda63] mt-0.5 shrink-0" />
            <span>
              Your video stays on this device. You choose whether to send us the file.
            </span>
          </div>
        </div>

        {/* Step indicator */}
        <div className="mt-7 flex items-center gap-2 sm:gap-3 flex-wrap">
          {steps.map((s, i) => (
            <div key={s.n} className="flex items-center gap-2 sm:gap-3">
              <div
                className={`flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full border transition-colors ${
                  s.active
                    ? 'border-[#1dda63]/40 bg-[#1dda63]/[0.07]'
                    : s.done
                      ? 'border-white/10 bg-white/[0.04]'
                      : 'border-white/10 bg-transparent'
                }`}
              >
                <StepBadge n={s.n} done={s.done} active={s.active} />
                <span className={`text-sm font-medium ${s.active || s.done ? 'text-white' : 'text-gray-500'}`}>
                  {s.title}
                </span>
              </div>
              {i < steps.length - 1 && <div className="w-4 sm:w-8 h-px bg-white/15" />}
            </div>
          ))}
        </div>
      </div>

      {/* ── Step 1: Details ────────────────────────────── */}
      <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5 sm:p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <StepBadge n={1} done={detailsDone} active={!detailsDone} />
          <div>
            <h2 className="font-semibold leading-tight">Describe the sign</h2>
            <p className="text-xs text-gray-500 mt-0.5">What are you about to capture?</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block text-sm">
            <span className="text-gray-400">Gloss (word/letter)</span>
            <input value={gloss} onChange={e => setGloss(e.target.value)} placeholder="e.g. HELLO or A"
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent transition-shadow" />
          </label>
          <label className="block text-sm">
            <span className="text-gray-400">Language</span>
            <select value={language} onChange={e => setLanguage(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent">
              <option value="asl">ASL</option>
              <option value="bsl">BSL</option>
              <option value="isl">ISL</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-gray-400">Category</span>
            <select value={category} onChange={e => setCategory(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent">
              <option value="alphabet">Alphabet</option>
              <option value="numbers">Numbers</option>
              <option value="greetings">Greetings</option>
              <option value="common">Common words</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-gray-400">Difficulty</span>
            <select value={difficulty} onChange={e => setDifficulty(e.target.value as typeof difficulty)}
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent">
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </label>
          <label className="block text-sm sm:col-span-2 lg:col-span-3">
            <span className="text-gray-400">How to sign it</span>
            <input value={description} onChange={e => setDescription(e.target.value)}
              placeholder="e.g. Open hand starts at forehead and moves outward like a salute"
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent transition-shadow" />
          </label>
          <label className="block text-sm sm:col-span-2 lg:col-span-1">
            <span className="text-gray-400">Memory tip <span className="text-gray-600">(optional)</span></span>
            <input value={mnemonic} onChange={e => setMnemonic(e.target.value)} placeholder="e.g. A casual salute wave"
              className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 placeholder:text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#1dda63] focus:border-transparent transition-shadow" />
          </label>
        </div>
      </section>

      {/* ── Step 2: Capture ────────────────────────────── */}
      <section className="rounded-3xl bg-white/[0.03] border border-white/10 p-5 sm:p-6 mb-6">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <StepBadge n={2} done={captureDone} active={detailsDone && !captureDone} />
            <div>
              <h2 className="font-semibold leading-tight">Capture the sign</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                One snap for a still handshape · record for signs with movement · one hand or two
              </p>
            </div>
          </div>
          {isActive && (
            <span className={`hidden sm:inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${
              handVisible
                ? 'text-[#1dda63] border-[#1dda63]/30 bg-[#1dda63]/[0.06]'
                : 'text-amber-400 border-amber-400/25 bg-amber-400/[0.06]'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${handVisible ? 'bg-[#1dda63]' : 'bg-amber-400 animate-pulse'}`} />
              {!handVisible ? 'Show your hand' : live?.second ? 'Both hands tracked' : 'One hand tracked'}
            </span>
          )}
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          {/* Camera */}
          <div className="relative bg-[#0a0a0a] rounded-2xl overflow-hidden aspect-[4/3] border border-white/10">
            <video ref={videoRef} className="w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} playsInline muted />
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ transform: 'scaleX(-1)' }} />

            {/* snap flash */}
            <div className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${snapFlash ? 'opacity-40' : 'opacity-0'}`} />

            {!isActive && !isLoading && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 text-white">
                <Camera className="w-12 h-12 mb-4 opacity-60" />
                <p className="text-lg mb-4">Start the camera to capture</p>
                <button onClick={startCamera} className="px-6 py-3 bg-[#1dda63] hover:bg-[#15b850] text-[#072012] rounded-xl font-semibold transition-colors">
                  Start Camera
                </button>
              </div>
            )}
            {isLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 text-white">
                <Loader2 className="w-10 h-10 animate-spin mb-3" />
                <p>Loading hand tracking model…</p>
              </div>
            )}
            {error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/80 text-white p-4">
                <CameraOff className="w-10 h-10 mb-3 text-red-400" />
                <p className="text-center text-red-300">{error}</p>
                <button onClick={startCamera} className="mt-4 px-4 py-2 bg-[#1dda63] hover:bg-[#15b850] text-[#072012] rounded-lg text-sm font-semibold transition-colors">
                  Try Again
                </button>
              </div>
            )}

            {/* countdown overlay */}
            {countdown !== null && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                <span key={countdown} className="text-8xl font-bold text-white drop-shadow-lg animate-ping-once">
                  {countdown}
                </span>
              </div>
            )}

            {isActive && (
              <>
                {/* top bar: mirror + recording state */}
                <div className="absolute top-3 inset-x-3 flex items-start justify-between">
                  {recording ? (
                    <div className="flex flex-col gap-1.5">
                      <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/90 text-white text-xs font-semibold">
                        <Circle className="w-2.5 h-2.5 fill-current animate-pulse" /> REC {(recordElapsed / 1000).toFixed(1)}s
                      </span>
                    </div>
                  ) : <div />}
                  <button
                    onClick={() => setMirror(m => !m)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium backdrop-blur border transition-colors ${
                      mirror ? 'bg-black/50 border-[#1dda63]/40 text-[#1dda63]' : 'bg-black/50 border-white/15 text-gray-300'
                    }`}
                    title="Flip if the 3D preview shows the wrong hand"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" /> Mirror
                  </button>
                </div>

                {/* recording progress */}
                {recording && (
                  <div className="absolute bottom-[4.75rem] inset-x-4 h-1 rounded-full bg-white/20 overflow-hidden">
                    <div className="h-full bg-red-500 rounded-full" style={{ width: `${Math.min(100, (recordElapsed / RECORD_MAX_MS) * 100)}%` }} />
                  </div>
                )}

                {/* bottom control bar — camera-app style */}
                <div className="absolute inset-x-0 bottom-0 px-4 pt-8 pb-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
                  <div className="flex items-center justify-center gap-6">
                    <button
                      onClick={snapPose}
                      disabled={!handVisible || recording || countdown !== null}
                      className="group flex flex-col items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Snap a single pose (Space)"
                    >
                      <span className="w-14 h-14 rounded-full bg-white group-hover:bg-gray-200 group-active:scale-90 transition-all flex items-center justify-center ring-4 ring-white/25">
                        <Aperture className="w-6 h-6 text-[#0a0a0a]" />
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-gray-300">Snap</span>
                    </button>

                    {recording ? (
                      <button onClick={stopRecording} className="group flex flex-col items-center gap-1" title="Stop recording">
                        <span className="w-14 h-14 rounded-full bg-red-500 group-hover:bg-red-600 group-active:scale-90 transition-all flex items-center justify-center ring-4 ring-red-500/30">
                          <Square className="w-5 h-5 text-white fill-current" />
                        </span>
                        <span className="text-[10px] uppercase tracking-wide text-gray-300">Stop</span>
                      </button>
                    ) : (
                      <button
                        onClick={startRecording}
                        disabled={!handVisible || countdown !== null}
                        className="group flex flex-col items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Record motion: 3-2-1 countdown, then up to 3 seconds"
                      >
                        <span className="w-14 h-14 rounded-full bg-white/15 backdrop-blur group-hover:bg-white/25 group-active:scale-90 transition-all flex items-center justify-center ring-4 ring-white/15">
                          <Circle className="w-6 h-6 text-red-500 fill-current" />
                        </span>
                        <span className="text-[10px] uppercase tracking-wide text-gray-300">Record</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Live 3D preview */}
          <div className="relative bg-white/[0.02] rounded-2xl border border-white/10 overflow-hidden aspect-[4/3]">
            <span className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/50 backdrop-blur text-xs font-medium text-gray-300 border border-white/10">
              <Hand className="w-3.5 h-3.5 text-[#1dda63]" /> What gets saved
            </span>
            {live ? (
              <LiveHand hands={live} />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 text-sm p-6 text-center">
                <Hand className="w-8 h-8 mb-3 opacity-40" />
                Your tracked hand appears here
                <span className="text-xs text-gray-600 mt-1">If it looks like the wrong hand, or you lead with your left, toggle Mirror</span>
              </div>
            )}
          </div>
        </div>

        {isActive && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5" /> Press <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/10 text-gray-300 font-mono text-[10px]">Space</kbd> to snap
            </span>
            <span>Record gives you a 3-2-1 countdown, then samples for up to 3 seconds.</span>
            <button onClick={stopCamera} className="ml-auto text-gray-400 hover:text-white transition-colors">
              Stop camera
            </button>
          </div>
        )}
      </section>

      {/* ── Step 3: Review & export ────────────────────── */}
      <section className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
        captureDone ? 'bg-white/[0.03] border-[#1dda63]/25' : 'bg-white/[0.02] border-white/10'
      }`}>
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <StepBadge n={3} done={false} active={captureDone} />
            <div>
              <h2 className="font-semibold leading-tight">Review &amp; export</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {captureDone
                  ? `${poses.length} pose${poses.length === 1 ? '' : 's'} · ${poses.length > 1 ? `${(poses[poses.length - 1].timestamp / 1000).toFixed(1)}s motion` : 'static handshape'}`
                  : 'Capture at least one pose to unlock'}
              </p>
            </div>
          </div>
          {captureDone && (
            <button onClick={clearPoses} className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-400 transition-colors">
              <Trash2 className="w-3.5 h-3.5" /> Clear all
            </button>
          )}
        </div>

        {!captureDone ? (
          <p className="text-sm text-gray-600 py-4 text-center">
            Nothing recorded yet. Your playback and file will appear here.
          </p>
        ) : (
          <div className="grid lg:grid-cols-2 gap-5">
            {/* Playback preview */}
            <div>
              <div className="rounded-2xl border border-white/10 overflow-hidden bg-white/[0.02]">
                {draft && <SignStage sign={draft} className="h-[260px]" />}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {poses.map((p, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs tabular-nums text-gray-300">
                    <Clock className="w-3 h-3 text-gray-500" />
                    {`#${i + 1} · ${p.timestamp}ms`}
                    <button onClick={() => removePose(i)} aria-label={`Remove pose ${i + 1}`} className="text-gray-500 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Export */}
            <div className="flex flex-col">
              <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 mb-3">
                <div className="flex items-center gap-2.5 mb-2">
                  <FileJson className="w-4 h-4 text-[#1dda63]" />
                  <span className="text-sm font-semibold font-mono">{draft?.id}.json</span>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Standard SignBridge <code className="text-gray-400">SignSequence</code> format: {poses.length} pose{poses.length === 1 ? '' : 's'},
                  21 landmarks each. Email it to{' '}
                  <a href="mailto:ammar@mycocoon.life?subject=SignBridge%20sign%20capture" className="text-[#1dda63] hover:underline">ammar@mycocoon.life</a>{' '}
                  and we&apos;ll review and add it.
                </p>
                <details className="mt-3 group">
                  <summary className="text-xs text-gray-400 cursor-pointer hover:text-white transition-colors select-none">
                    Peek at the JSON
                  </summary>
                  <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-black/40 border border-white/10 p-3 text-[10px] leading-relaxed text-gray-400">
                    {exportJson}
                  </pre>
                </details>
              </div>

              <div className="flex flex-wrap gap-2 mt-auto">
                <button onClick={downloadJson} className="flex-1 min-w-[10rem] inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#1dda63] hover:bg-[#15b850] text-[#072012] rounded-xl text-sm font-semibold transition-colors">
                  <Download className="w-4 h-4" /> Download JSON
                </button>
                <button onClick={copyJson} className="flex-1 min-w-[10rem] inline-flex items-center justify-center gap-2 px-4 py-3 bg-white/[0.08] hover:bg-white/[0.12] text-white rounded-xl text-sm font-semibold border border-white/10 transition-colors">
                  {copied ? <Check className="w-4 h-4 text-[#1dda63]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied!' : 'Copy JSON'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
