'use client';

import { useEffect, useRef, useState } from 'react';
import type { Landmark, SignPose } from '@/lib/signs/types';
import { drawHand, framePoses, type HandFrame } from '@/lib/hand/renderer';

interface Props {
  poses: SignPose[];
  /** Length of one loop in ms. 0 for a still handshape. */
  duration?: number;
  playing?: boolean;
  speed?: number;
  /** Let people drag (or use arrow keys) to turn the hand. */
  interactive?: boolean;
  /** thumb..pinky: 1 marks a finger to fix. Five more for the other hand of a two-handed sign. */
  tint?: number[];
  /** Fixed framing, so the hand doesn't jump in size as a word is spelled. */
  frame?: HandFrame;
  /** One hand: show the other hand. Two hands: show them from the front, as others see them. */
  flip?: boolean;
  label: string;
  className?: string;
}

const lerp = (a: Landmark[], b: Landmark[], t: number): Landmark[] =>
  a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t, p[2] + (b[i][2] - p[2]) * t] as Landmark);
const ease = (t: number) => t * t * (3 - 2 * t);

interface Shown { a: Landmark[]; b?: Landmark[] }
const both = (p: SignPose): Shown => ({ a: p.landmarks, b: p.secondHandLandmarks });
const blend = (p: Shown, q: Shown, t: number): Shown => ({ a: lerp(p.a, q.a, t), b: p.b && q.b ? lerp(p.b, q.b, t) : q.b });

function poseAt(poses: SignPose[], ms: number): Shown {
  for (let i = 0; i < poses.length - 1; i++) {
    const a = poses[i], b = poses[i + 1];
    if (ms <= b.timestamp) {
      const t = Math.max(0, (ms - a.timestamp) / Math.max(1, b.timestamp - a.timestamp));
      return blend(both(a), both(b), poses.length > 8 ? t : ease(t));
    }
  }
  return both(poses[poses.length - 1]);
}

const MORPH_MS = 260;
const PAUSE_MS = 500; // rest between loops of a moving sign

/** A drawn hand. Only repaints when something changes. */
export function HandCanvas({ poses, duration = 0, playing = true, speed = 1, interactive = false, tint, frame, flip = false, label, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const s = useRef({ yaw: 0, pitch: 0, shown: null as Shown | null, visible: false, kick: () => {} });
  const live = useRef({ tint, playing, speed, flip });

  useEffect(() => {
    live.current = { tint, playing, speed, flip };
    s.current.kick();
  }, [tint, playing, speed, flip]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !poses.length) return;
    const st = s.current;
    const view = frame ?? framePoses(poses);
    const from = st.shown;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, start = 0, clock = 0, last = 0;

    const paint = (now: number) => {
      raf = 0;
      if (!st.visible) return;
      if (!start) start = now;
      const morph = from && !still ? Math.min(1, (now - start) / MORPH_MS) : 1;
      const moving = duration > 0 && live.current.playing;
      if (moving && morph >= 1) clock += (last ? now - last : 0) * live.current.speed;
      last = now;
      let l = duration > 0 ? poseAt(poses, Math.min(duration, clock % (duration + PAUSE_MS))) : both(poses[0]);
      if (morph < 1) l = blend(from!, l, ease(morph));
      st.shown = l;
      const { tint, flip } = live.current, turned = flip && !!l.b;
      if (!drawHand(canvas, l.a, { yaw: st.yaw + (turned ? Math.PI : 0), pitch: st.pitch, frame: view, tint, flip: flip && !turned, second: l.b })) { setFailed(true); return; }
      if (morph < 1 || moving) raf = requestAnimationFrame(paint);
      else last = 0;
    };
    st.kick = () => { if (!raf) raf = requestAnimationFrame(paint); };

    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 1.75);
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; st.kick(); }
    };
    const ro = new ResizeObserver(size);
    const io = new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; if (st.visible) st.kick(); }, { rootMargin: '120px' });
    size();
    ro.observe(canvas);
    io.observe(canvas);
    return () => { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); };
  }, [poses, duration, frame]);

  const turn = (dx: number, dy: number) => {
    const st = s.current;
    st.yaw += dx;
    st.pitch = Math.max(-1.2, Math.min(1.2, st.pitch + dy));
    st.kick();
  };

  if (failed) {
    return <div className={`flex items-center justify-center p-4 text-center text-sm text-stage-ink ${className}`}>This browser can’t draw the hand. Follow the written steps instead.</div>;
  }
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={interactive ? `${label}. Drag or use the arrow keys to turn the hand.` : label}
      tabIndex={interactive ? 0 : undefined}
      className={`block h-full w-full ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      style={interactive ? { touchAction: 'pan-y' } : undefined}
      onPointerDown={interactive ? e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} } : undefined}
      onPointerMove={interactive ? e => { if (e.buttons & 1) turn(e.movementX * 0.012, e.pointerType === 'mouse' ? e.movementY * 0.012 : 0); } : undefined}
      onDoubleClick={interactive ? () => { s.current.yaw = 0; s.current.pitch = 0; s.current.kick(); } : undefined}
      onKeyDown={interactive ? e => {
        const d = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
        if (d) { e.preventDefault(); turn(d[0], d[1]); }
      } : undefined}
    />
  );
}
