'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import type { Landmark, SignSequence } from '@/lib/signs/types';
import { Coach, type Feedback } from '@/lib/scoring/coach';
import { loadTracker, toLandmarks } from '@/lib/tracking';

const PALM = [[0,5],[0,9],[0,13],[0,17],[5,9],[9,13],[13,17]];
const FINGERS = [[0,1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
// Heat scale: red is far off, orange is close, lime is nearly there, green is right.
const HEAT: [number, number[]][] = [[15, [239, 68, 68]], [42, [249, 115, 22]], [60, [190, 226, 53]], [74, [29, 218, 99]]];
function heat(score: number): string {
  let i = HEAT.findIndex(([at]) => score <= at);
  if (i < 0) i = HEAT.length - 1;
  const [b, hi] = HEAT[i], [a, lo] = HEAT[Math.max(0, i - 1)];
  const t = b === a ? 1 : Math.min(1, Math.max(0, (score - a) / (b - a)));
  return `rgb(${lo.map((v, k) => Math.round(v + (hi[k] - v) * t)).join(' ')})`;
}
const heatWord = (score: number) => (score >= 70 ? 'right' : score >= 50 ? 'nearly right' : 'needs fixing');
const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const WAITING = { headline: 'Show your hand', tip: 'Hold it up so the whole hand is in the picture.' };

interface Props {
  sign: SignSequence;
  /** Fires once per sign, with how sure the coach was (0-100). */
  onPass: (score: number) => void;
  /** thumb..pinky, 1 = needs fixing. Lets the model hand point at the same finger. */
  onTint?: (tint: number[]) => void;
  /** Fires when the picture appears, so the page can bring hand and camera into view together. */
  onStart?: () => void;
  className?: string;
}

export function CoachCamera({ sign, onPass, onTint, onStart, className = '' }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'off' | 'loading' | 'on'>('off');
  const [error, setError] = useState('');
  const [fb, setFb] = useState<Feedback | null>(null);
  const [words, setWords] = useState(WAITING);

  // The frame loop outlives renders, so it reads everything that can change from here.
  const live = useRef({ coach: new Coach(sign.gloss), onPass, onTint, passed: false });
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const run = useRef(0);
  const pending = useRef({ text: '', since: 0 });

  useEffect(() => { live.current.onPass = onPass; live.current.onTint = onTint; }, [onPass, onTint]);
  useEffect(() => {
    live.current.coach = new Coach(sign.gloss);
    live.current.passed = false;
    pending.current = { text: '', since: 0 };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new sign resets the running coach
    setFb(null);
    setWords(WAITING);
    live.current.onTint?.([]);
  }, [sign.gloss]);

  const draw = useCallback((hand: Landmark[] | null, f: Feedback | null) => {
    const c = canvas.current, v = video.current;
    if (!c || !v) return;
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!hand) return;
    const u = c.width / 640, at = (i: number) => [hand[i][0] * c.width, hand[i][1] * c.height] as const;
    const line = (joints: number[], width: number, colour: string) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * u;
      ctx.beginPath();
      joints.forEach((j, k) => (k ? ctx.lineTo(...at(j)) : ctx.moveTo(...at(j))));
      ctx.stroke();
    };
    const dot = (i: number, r: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(...at(i), r * u, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.lineCap = ctx.lineJoin = 'round';
    const colours = FINGERS.map((_, i) => (f ? heat(f.scores[i]) : '#f4efe3'));
    // A dark edge keeps the lines readable over skin and bright rooms.
    for (const l of [...PALM, ...FINGERS]) line(l, 8, 'rgb(6 14 10 / .55)');
    for (const l of PALM) line(l, 3, 'rgb(244 239 227 / .85)');
    FINGERS.forEach((l, i) => line(l, 5, colours[i]));
    FINGERS.forEach((l, i) => l.forEach((j, k) => {
      if (!j) return;
      const r = k === l.length - 1 ? 4.8 : 3.6;
      dot(j, r + 1, 'rgb(6 14 10 / .55)');
      dot(j, r, colours[i]);
    }));
    dot(0, 4, '#f4efe3');
  }, []);

  const onHand = useCallback((hand: Landmark[] | null, aspect: number, now: number) => {
    const l = live.current;
    if (!hand) {
      if (!l.passed) { l.coach.lost(); setFb(null); setWords(WAITING); l.onTint?.([]); }
      draw(null, null);
      return;
    }
    const f = l.coach.update(hand, aspect, now);
    setFb(f);
    draw(hand, f);
    // Keep advice on screen long enough to read. Good news shows at once.
    const p = pending.current, text = f.headline + f.tip;
    if (p.text !== text) pending.current = { text, since: now };
    if (f.passed || f.match >= 0.6 || now - pending.current.since > 350) {
      setWords(w => (w.headline + w.tip === text ? w : { headline: f.headline, tip: f.tip }));
      l.onTint?.(f.fingers.map(x => (x === 'fix' && !f.passed ? 1 : 0)));
    }
    if (f.passed && !l.passed) { l.passed = true; l.onPass(Math.round(f.match * 100)); }
  }, [draw]);

  const stop = useCallback(() => {
    run.current++;
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    setState('off');
    setFb(null);
    setWords(WAITING);
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    const id = ++run.current;
    setState('loading');
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      const [s, tracker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' } })
          .then(s => { stream.current = s; return s; }),
        loadTracker(),
      ]);
      if (id !== run.current) { s.getTracks().forEach(t => t.stop()); return; }
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      setState('on');
      onStart?.();
      let lastTime = -1;
      const tick = () => {
        if (id !== run.current) return;
        if (v.videoWidth && v.currentTime !== lastTime) {
          lastTime = v.currentTime;
          const now = performance.now();
          const found = tracker.detectForVideo(v, now).landmarks[0];
          onHand(found ? toLandmarks(found) : null, v.videoWidth / v.videoHeight, now);
        }
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      if (id !== run.current) return;
      stop();
      const name = (e as Error).name;
      setError(
        name === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in your browser’s address bar, then try again.'
        : name === 'NotFoundError' ? 'No camera was found. You can still learn from the hand model.'
        : name === 'NotReadableError' ? 'Another app is using your camera. Close it, then try again.'
        : 'Hand tracking didn’t load. Check your connection, then try again.');
    }
  };

  const on = state === 'on';
  const good = !!fb && (fb.passed || fb.headline === 'Hold it there');
  return (
    <div className={`flex flex-col ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-t-2xl border border-b-0 border-line bg-black">
        <video ref={video} className="h-full w-full -scale-x-100 object-cover" playsInline muted />
        <canvas ref={canvas} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" aria-hidden />
        {!on && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-panel p-5 text-center">
            {state === 'loading' ? (
              <><Loader2 className="h-9 w-9 animate-spin text-accent" /><p className="text-mute">Starting the camera. The first time takes a few seconds.</p></>
            ) : (
              <>
                <p className="max-w-xs text-lg font-medium" role={error ? 'alert' : undefined}>{error || `Sign ${sign.gloss} and see what to fix`}</p>
                <button onClick={start} className="btn-main"><Camera className="h-5 w-5" /> {error ? 'Try again' : 'Start camera'}</button>
                {!error && <p className="max-w-xs text-sm text-mute">Your video stays on this device. Nothing is recorded or uploaded.</p>}
              </>
            )}
          </div>
        )}
        {on && <button onClick={stop} className="absolute right-3 top-3 rounded-lg bg-black/70 px-3 py-2 text-sm font-medium">Stop camera</button>}
      </div>
      <div className={`rounded-b-2xl border p-4 transition-colors sm:p-5 ${good ? 'border-accent bg-accent text-[#062010]' : 'border-line bg-panel'}`}>
        <div className="min-h-[4.75rem]" aria-live="polite">
          <p className="text-xl font-bold sm:text-2xl">{on ? words.headline : 'Your coach'}</p>
          <p className={`mt-1 leading-snug ${good ? '' : 'text-mute'}`}>{on ? words.tip : 'Start the camera and tips appear here as you sign.'}</p>
        </div>
        <div className={`h-2 overflow-hidden rounded-full ${good ? 'bg-[#062010]/20' : 'bg-panel-2'}`}>
          <div className={`h-full rounded-full ${good ? 'bg-[#062010]' : 'bg-accent'}`} style={{ width: `${Math.round((fb?.progress ?? 0) * 100)}%` }} />
        </div>
        <ul className="mt-4 grid grid-cols-5 gap-2 text-xs sm:text-sm" aria-label="Finger check">
          {FINGER_NAMES.map((n, i) => {
            const score = fb?.scores[i];
            const fix = score !== undefined && score < 50 && !good;
            return (
              <li key={n} className={fix ? 'font-semibold' : good ? '' : 'text-mute'}>
                {n}<span className="sr-only">{score === undefined ? '' : ` ${heatWord(score)}`}</span>
                <span aria-hidden className={`mt-1.5 block h-2 overflow-hidden rounded-full ${good ? 'bg-[#062010]/20' : 'bg-panel-2'}`}>
                  {score !== undefined && <span className="block h-full rounded-full" style={{ width: `${score}%`, background: good ? '#062010' : heat(score) }} />}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
