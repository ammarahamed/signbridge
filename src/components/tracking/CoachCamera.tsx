'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import type { Landmark, SignSequence } from '@/lib/signs/types';
import { HandsCoach, TwoHands, type HandsFeedback } from '@/lib/scoring/hands-coach';
import { PASS, setLevel, useLevel } from '@/lib/scoring/level';
import { useProgressStore } from '@/lib/storage/progress-store';
import { SecondLook, expectHands, loadTracker, toLandmarks } from '@/lib/tracking';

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
const HANG_OF_IT = 10; // right signs on the easy level before we suggest the exact one
const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

interface Props {
  sign: SignSequence;
  /** Fires once per sign, with how sure the coach was (0-100). */
  onPass: (score: number) => void;
  /** thumb..pinky, 1 = needs fixing, then the same for the other hand. Lets the drawn hands point at the same finger. */
  onTint?: (tint: number[]) => void;
  /** Fires when the picture appears, so the page can bring hand and camera into view together. */
  onStart?: () => void;
  className?: string;
}

/** Set the tracker up for one hand or two. The second look loads in the background. */
async function prepare(l: { look: SecondLook | null }, two: boolean) {
  await expectHands(two ? 2 : 1);
  if (!two) { l.look = null; return; }
  l.look ??= new SecondLook();
  l.look.load().catch(() => {}); // without it, tracking still works
}

export function CoachCamera({ sign, onPass, onTint, onStart, className = '' }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'off' | 'loading' | 'on'>('off');
  const [error, setError] = useState('');
  const [fb, setFb] = useState<HandsFeedback | null>(null);
  const [words, setWords] = useState(() => new HandsCoach(sign).waiting());
  const [got, setGot] = useState<number | null>(null); // how close the passing go was
  const level = useLevel();
  const ready = useProgressStore(s => Object.values(s.signsLearned).reduce((n, x) => n + (x.bestScore ? x.attempts : 0), 0) >= HANG_OF_IT);

  // The frame loop outlives renders, so it reads everything that can change from here.
  const live = useRef({ coach: null as HandsCoach | null, hands: new TwoHands(), look: null as SecondLook | null, onPass, onTint, passed: false });
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const run = useRef(0);
  const pending = useRef({ text: '', since: 0 });

  useEffect(() => { live.current.onPass = onPass; live.current.onTint = onTint; }, [onPass, onTint]);
  useEffect(() => {
    const coach = new HandsCoach(sign, level);
    live.current.coach = coach;
    if (stream.current) void prepare(live.current, sign.twoHanded);
    live.current.passed = false;
    pending.current = { text: '', since: 0 };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new sign resets the running coach
    setFb(null);
    setGot(null);
    setWords(coach.waiting());
    live.current.onTint?.([]);
  }, [sign, level]);

  const draw = useCallback((hands: (Landmark[] | null)[], f: HandsFeedback | null) => {
    const c = canvas.current, v = video.current;
    if (!c || !v) return;
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    const u = c.width / 640;
    hands.forEach((hand, n) => {
      if (!hand) return;
      const at = (i: number) => [hand[i][0] * c.width, hand[i][1] * c.height] as const;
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
      const colours = FINGERS.map((_, i) => (f?.hands[n] ? heat(f.hands[n]![i]) : '#f4efe3'));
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
    });
  }, []);

  const onHands = useCallback((found: Landmark[][], aspect: number, now: number) => {
    const l = live.current, coach = l.coach;
    if (!coach) return;
    const hands = l.hands.update(found, now);
    if (!hands.some(Boolean)) {
      if (!l.passed) { coach.lost(); setFb(null); setWords(coach.waiting()); l.onTint?.([]); }
      draw([], null);
      return;
    }
    const f = coach.update(hands, aspect, now);
    setFb(f);
    draw(hands, f);
    // Keep advice on screen long enough to read. Good news shows at once.
    const p = pending.current, text = f.headline + f.tip;
    if (p.text !== text) pending.current = { text, since: now };
    if (f.passed || f.headline === 'Hold it there' || now - pending.current.since > 350) {
      setWords(w => (w.headline + w.tip === text ? w : { headline: f.headline, tip: f.tip }));
      l.onTint?.(f.tint);
    }
    if (f.passed && !l.passed) { l.passed = true; const score = Math.round(f.match * 100); setGot(score); l.onPass(score); }
  }, [draw]);

  const stop = useCallback(() => {
    run.current++;
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    live.current.hands.clear();
    live.current.coach?.lost();
    setState('off');
    setFb(null);
    if (live.current.coach) setWords(live.current.coach.waiting());
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    const id = ++run.current;
    setState('loading');
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      const [s, tracker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' } })
          .then(s => { stream.current = s; return s; }),
        loadTracker(),
      ]);
      if (id !== run.current) { s.getTracks().forEach(t => t.stop()); return; }
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      await prepare(live.current, sign.twoHanded);
      if (id !== run.current) return;
      setState('on');
      onStart?.();
      let lastTime = -1;
      const tick = () => {
        if (id !== run.current) return;
        if (v.videoWidth && v.currentTime !== lastTime) {
          lastTime = v.currentTime;
          const now = performance.now();
          const found = tracker.detectForVideo(v, now).landmarks.map(toLandmarks), look = live.current.look;
          if (found.length === 1 && look) { const other = look.look(v, found[0], now); if (other) found.push(other); }
          onHands(found, v.videoWidth / v.videoHeight, now);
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
  const close = got ?? Math.round((fb?.match ?? 0) * 100), need = Math.round(PASS[level] * 100);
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
                <p className="max-w-xs text-lg font-medium" role={error ? 'alert' : undefined}>{error || `Sign ${sign.gloss}${sign.twoHanded ? ' with both hands' : ''} and see what to fix`}</p>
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm font-semibold">
          <p className="text-lg">{close}% there</p>
          <div className="flex gap-1.5" role="group" aria-label="How close is close enough">
            {(['easy', 'exact'] as const).map(l => (
              <button key={l} onClick={() => setLevel(l)} aria-pressed={level === l}
                className={`min-h-10 rounded-lg border px-3 font-medium ${level === l ? (good ? 'border-[#062010] bg-[#062010] text-accent' : 'border-accent bg-accent text-[#062010]') : good ? 'border-[#062010]/50' : 'border-line text-paper hover:bg-panel-2'}`}>
                {l === 'easy' ? 'Easy' : 'Exact'} {Math.round(PASS[l] * 100)}%
              </button>
            ))}
          </div>
        </div>
        <div className={`relative mt-2.5 h-2.5 rounded-full ${good ? 'bg-[#062010]/20' : 'bg-panel-2'}`} aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${close}%`, background: good ? '#062010' : heat(Math.min(73, (close / need) * 73)) }} />
          <span className={`absolute -inset-y-1 w-0.5 rounded-full ${good ? 'bg-[#062010]' : 'bg-paper'}`} style={{ left: `${need}%` }} />
        </div>
        {level === 'easy' && ready && <p className={`mt-2.5 text-sm ${good ? '' : 'text-mute'}`}>You’re getting the hang of it. Try Exact when you’re ready.</p>}
        {(!sign.twoHanded ? [''] : fb?.leftHanded ? ['Left hand', 'Right hand'] : ['Right hand', 'Left hand']).map((side, n) => (
          <div key={n} className="mt-4">
            {side && <p className={`mb-1.5 text-sm font-semibold ${good ? '' : 'text-paper'}`}>{side}</p>}
            <ul className="grid grid-cols-5 gap-2 text-xs sm:text-sm" aria-label={side ? `${side}: finger check` : 'Finger check'}>
              {FINGER_NAMES.map((name, i) => {
                const score = fb?.rows[n]?.[i];
                const fix = score !== undefined && score < 50 && !good;
                return (
                  <li key={name} className={fix ? 'font-semibold' : good ? '' : 'text-mute'}>
                    {name}<span className="sr-only">{score === undefined ? '' : ` ${heatWord(score)}`}</span>
                    <span aria-hidden className={`mt-1.5 block h-2 overflow-hidden rounded-full ${good ? 'bg-[#062010]/20' : 'bg-panel-2'}`}>
                      {score !== undefined && <span className="block h-full rounded-full" style={{ width: `${score}%`, background: good ? '#062010' : heat(score) }} />}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
