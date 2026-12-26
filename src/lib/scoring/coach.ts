import type { Landmark } from '@/lib/signs/types';
import { CLASSES, FINGER_OPENNESS, classify, dist, fingerScores, normalizeHand, tellingFinger } from './letter-model';
import { HOLD_MS, PASS, scale, type Level } from './level';

export type FingerState = 'ok' | 'fix';
export interface Feedback {
  /** 0..1, how close this is to the target sign right now. PASS says how much is enough. */
  match: number;
  /** 0..1, how much of the steady hold (or of the movement) is done. */
  progress: number;
  passed: boolean;
  /** Another sign the hand clearly looks like, if any. */
  looksLike: string | null;
  headline: string;
  tip: string;
  /** thumb, index, middle, ring, pinky */
  fingers: FingerState[];
  /** 0-100 for each finger, same order. Drives the colours on the camera lines. */
  scores: number[];
}

const FINGERS = ['thumb', 'index finger', 'middle finger', 'ring finger', 'pinky'];
const FIX_BELOW = 50;
const MATCH_AT = 0.6; // confidence needed. On unseen recordings a wrong letter reached this about 1 time in 1,000.
// On the easy level a hand that is roughly right passes too, unless it is clearly another sign.
const EASY_AT = 0.4, EASY_FINGERS = 65, NO_FINGER_UNDER = 40, CLEARLY_OTHER = 0.45;
const SMOOTH_MS = 140;
const MOVE_TIMEOUT_MS = 3500;

export const isMotion = (gloss: string) => gloss === 'J' || gloss === 'Z';
/** The trained model knows ASL letters and numbers only. Other signs go to pair-coach.ts. */
export const isGraded = (sign: { language: string; gloss: string }) => sign.language === 'asl' && /^[A-Z0-9]$/.test(sign.gloss);

// What to change when the hand looks like `key[1]` but should be `key[0]`.
const PAIR_TIPS: Record<string, string> = {
  AS: 'Move your thumb off the front. Rest it against the side of your index finger.',
  AT: 'Take your thumb out from between your fingers and rest it on the side.',
  AM: 'Take your thumb out from under your fingers and rest it on the side.',
  AN: 'Take your thumb out from under your fingers and rest it on the side.',
  AO: 'Close your fingers into a tight fist, with the thumb straight up the side.',
  AC: 'Close your fingers into a tight fist, with the thumb straight up the side.',
  BC: 'Straighten your fingers and fold your thumb across your palm.',
  AE: 'Close your fingers into a full fist, with the thumb straight up the side.',
  SA: 'Bring your thumb across the front of your fingers.',
  ST: 'Pull your thumb out and wrap it across the front of your fingers.',
  SE: 'Close the fist fully, with your thumb over the fingers and not under them.',
  SM: 'Take your thumb out from under your fingers and lay it across the front.',
  SN: 'Take your thumb out from under your fingers and lay it across the front.',
  TA: 'Tuck your thumb between your index and middle fingers.',
  TN: 'Your thumb should sit under the index finger only, not two fingers.',
  TM: 'Your thumb should sit under the index finger only, not three fingers.',
  TS: 'Tuck your thumb between your index and middle fingers.',
  MN: 'Bring one more finger over your thumb. M covers it with three.',
  MT: 'Slide your thumb further across, under three fingers.',
  MS: 'Tuck your thumb under your first three fingers.',
  MA: 'Tuck your thumb under your first three fingers.',
  NM: 'Only two fingers go over your thumb. Let the ring finger drop.',
  NT: 'Slide your thumb further across, under two fingers.',
  NS: 'Tuck your thumb under your first two fingers.',
  NA: 'Tuck your thumb under your first two fingers.',
  ES: 'Open the fist slightly so your fingertips rest on your thumb.',
  EO: 'Bend your fingers down flatter. There should be no round gap.',
  EA: 'Fold your thumb in under your fingertips.',
  OE: 'Make it rounder, with your fingertips meeting your thumb in a circle.',
  OC: 'Close the gap so your fingertips touch your thumb.',
  CO: 'Open the gap between your fingertips and thumb.',
  UV: 'Bring your two fingers together.',
  UR: 'Uncross your fingers and hold them side by side.',
  UH: 'Point your two fingers up instead of sideways.',
  VU: 'Spread your two fingers apart.',
  VR: 'Uncross your fingers and spread them apart.',
  VK: 'Move your thumb down over your ring finger, not between your two fingers.',
  VW: 'Fold your ring finger down.',
  RU: 'Cross your middle finger behind your index finger.',
  RV: 'Cross your fingers instead of spreading them.',
  RD: 'Raise your middle finger too, and cross it behind your index finger.',
  KV: 'Bring your thumb up so it touches between your two fingers.',
  KU: 'Spread your two fingers and put your thumb between them.',
  KP: 'Point your fingers up. Pointing down makes it a P.',
  PK: 'Tip your wrist so your fingers point down.',
  PQ: 'Extend your middle finger as well.',
  GQ: 'Point sideways, not down.',
  GH: 'Fold your middle finger in. Only the index finger points.',
  HG: 'Extend your middle finger beside your index finger.',
  HU: 'Turn your hand so your two fingers point sideways.',
  QG: 'Tip your wrist so your index finger and thumb point down.',
  DX: 'Straighten your index finger.',
  D1: 'Bring your thumb to meet your middle fingertip, making a small circle.',
  DR: 'Fold your middle finger down to meet your thumb.',
  XD: 'Bend your index finger into a hook.',
  X1: 'Bend your index finger into a hook.',
  IY: 'Fold your thumb in. Only the pinky stands up.',
  YI: 'Stretch your thumb out as well as your pinky.',
  FO: 'Straighten your other three fingers.',
  WV: 'Raise your ring finger too.',
  WB: 'Hold your pinky down with your thumb, and spread the other three fingers.',
  BW: 'Raise your pinky too, and bring your four fingers together.',
  L1: 'Stretch your thumb out to the side.',
  LG: 'Point your index finger up and keep your thumb out to the side.',
};

// Numbers: read straight from which fingers are up and what the thumb touches.
function readNumber(q: Landmark[], p: number[]): string | null {
  const up = [[6, 8], [10, 12], [14, 16], [18, 20]].map(([k, t]) => dist(q[0], q[t]) / dist(q[0], q[k]));
  const touch = [8, 12, 16, 20].map(t => dist(q[4], q[t]));
  const [i, m, r, k] = up;
  const isUp = (v: number) => v > 1.17, isDown = (v: number) => v < 1.0;
  const out = dist(q[4], q[9]) > 2 && dist(q[4], q[5]) > 1.5;
  const all = up.every(isUp);
  if (all) return out ? '5' : dist(q[4], q[9]) < 1.5 ? '4' : null;
  if (isUp(m) && isUp(r) && isUp(k) && touch[0] < 0.8) return '9';
  if (isUp(i) && isUp(r) && isUp(k) && touch[1] < 0.9) return '8';
  if (isUp(i) && isUp(m) && isUp(k) && touch[2] < 0.95) return '7';
  if (isUp(i) && isUp(m) && isUp(r) && touch[3] < 1.15) return '6';
  if (isUp(i) && isUp(m) && isDown(r) && isDown(k)) {
    if (out) return '3';
    return dist(q[8], q[12]) > 0.75 ? '2' : null;
  }
  if (isUp(i) && m < 1.1 && isDown(r) && k < 1.1 && (!out || touch[1] < 1)) return '1';
  if (p[CLASSES.indexOf('O')] > 0.5) return '0';
  return null;
}
// Which fingers are straight in each number (thumb..pinky; null = not checked).
const NUMBER_UP: Record<string, (boolean | null)[]> = {
  '0': [null, false, false, false, false], '1': [false, true, false, false, false], '2': [false, true, true, false, false],
  '3': [true, true, true, false, false], '4': [false, true, true, true, true], '5': [true, true, true, true, true],
  '6': [null, true, true, true, false], '7': [null, true, true, false, true], '8': [null, true, false, true, true], '9': [null, false, true, true, true],
};
const NUMBER_CLASSES = '0123456789'.split('');

/** Follows one attempt at one sign, frame by frame. Pure logic: no camera, no DOM. */
export class Coach {
  private smooth: number[] | null = null;
  private near: number | null = null;
  private heat: number[] | null = null;
  private last = 0;
  private held = 0;
  private done = false;
  private path: { x: number; y: number; t: number }[] = [];
  private armed = 0; // when the starting handshape of a moving letter was locked in
  private readonly number: boolean;
  private readonly shape: string;
  private readonly labels: string[];

  constructor(readonly gloss: string, private readonly level: Level = 'easy') {
    this.number = /^[0-9]$/.test(gloss);
    this.shape = gloss === 'J' ? 'I' : gloss === 'Z' ? '1' : gloss;
    this.labels = this.number ? NUMBER_CLASSES : CLASSES;
  }

  /** Call when no hand is visible. */
  lost() { this.smooth = null; this.near = null; this.heat = null; this.held = 0; this.armed = 0; this.path = []; }

  update(raw: Landmark[], aspect: number, now: number): Feedback {
    const q = normalizeHand(raw, aspect);
    const p = classify(q);
    let probs = p;
    if (this.number) { const n = readNumber(q, p); probs = NUMBER_CLASSES.map(c => (c === n ? 1 : 0)); }
    const dt = this.last ? Math.min(200, now - this.last) : 0;
    this.last = now;
    const k = this.smooth ? 1 - Math.exp(-dt / SMOOTH_MS) : 1;
    this.smooth = this.smooth ? this.smooth.map((v, i) => v + (probs[i] - v) * k) : [...probs];

    // Z is drawn with a pointing hand, whichever way it is tilted.
    const sure = this.gloss === 'Z'
      ? Math.min(1, ['1', 'D', 'X'].reduce((t, c) => t + this.smooth![CLASSES.indexOf(c)], 0))
      : this.smooth[this.labels.indexOf(this.shape)] ?? 0;
    let top = 0;
    this.smooth.forEach((v, i) => { if (v > this.smooth![top]) top = i; });
    const topName = this.labels[top];
    const other = topName !== this.shape && topName !== 'none' && this.smooth[top] >= CLEARLY_OTHER;
    const raw5 = this.rawFingers(q), near = raw5.reduce((a, v) => a + v, 0) / 5;
    this.near = this.near === null ? near : this.near + (near - this.near) * k;
    const good = sure >= MATCH_AT || (this.level === 'easy' && !other && (sure >= EASY_AT || (this.near >= EASY_FINGERS && Math.min(...raw5) >= NO_FINGER_UNDER)));
    // How close: by the model when it is sure, by the fingers otherwise. It always agrees with the verdict.
    const close = sure >= MATCH_AT ? scale(sure, [[MATCH_AT, PASS.exact], [1, 1]]) : scale(this.near, [[0, 0.05], [EASY_FINGERS, PASS.easy], [100, PASS.exact - 0.01]]);
    const match = good ? Math.max(PASS[this.level], close) : Math.min(PASS[this.level] - (other ? 0.15 : 0.01), close);
    const looksLike = !good && topName !== this.shape && topName !== 'none' && this.smooth[top] >= 0.5 ? topName : null;
    const now5 = this.scoreFingers(raw5, good, looksLike);
    this.heat = this.heat ? this.heat.map((v, i) => v + (now5[i] - v) * k) : now5;
    const scores = this.heat.map(Math.round);
    const fingers = now5.map((v): FingerState => (v < FIX_BELOW ? 'fix' : 'ok'));

    if (isMotion(this.gloss)) return this.motion(raw, aspect, now, good, match, looksLike, fingers, scores, dt);

    this.held = good ? this.held + dt : Math.max(0, this.held - dt * 2);
    if (this.held >= HOLD_MS[this.level]) this.done = true;
    const progress = this.done ? 1 : this.held / HOLD_MS[this.level];
    if (this.done) return { match, progress, passed: true, looksLike: null, headline: `That’s ${this.gloss}`, tip: '', fingers, scores };
    if (good) return { match, progress, passed: false, looksLike: null, headline: 'Hold it there', tip: '', fingers, scores };
    return { match, progress, passed: false, looksLike, ...this.advice(looksLike, fingers, q), fingers, scores };
  }

  private advice(looksLike: string | null, fingers: FingerState[], q: Landmark[]): { headline: string; tip: string } {
    const pair = looksLike ? PAIR_TIPS[this.shape + looksLike] : undefined;
    const name = looksLike === '1' && !this.number ? 'a pointing finger' : looksLike;
    const headline = looksLike ? `That looks like ${name}` : 'Not quite yet';
    if (pair && !this.number) return { headline, tip: pair };
    // Only say straighten or curl when the bend is what's off. Otherwise the finger is in the wrong place.
    const off = FINGERS.map((_, k) => k).filter(k => fingers[k] === 'fix').sort((a, b) => (a || 9) - (b || 9));
    const i = off.find(k => this.bendOff(q, k)) ?? off[0];
    if (i !== undefined) {
      const straighter = this.shouldBeStraighter(q, i);
      return { headline, tip: !this.bendOff(q, i) ? `Move your ${FINGERS[i]} to match the picture.`
        : i === 0 ? (straighter ? 'Move your thumb out.' : 'Tuck your thumb in.')
        : `${straighter ? 'Straighten' : 'Curl'} your ${FINGERS[i]}.` };
    }
    return { headline, tip: 'Match the angle of the hand in the picture, and keep your whole hand in view.' };
  }

  private openness(q: Landmark[], i: number) { return dist(q[1 + i * 4], q[4 + i * 4]); }

  private bendOff(q: Landmark[], i: number): boolean {
    if (this.number) return true; // numbers are read from straight or folded alone
    const [mean, sd] = FINGER_OPENNESS[this.shape];
    return Math.abs(this.openness(q, i) - mean[i]) > Math.max(0.45, sd[i] * 2.2);
  }

  private shouldBeStraighter(q: Landmark[], i: number): boolean {
    if (this.number) return NUMBER_UP[this.gloss][i] === true;
    return this.openness(q, i) < FINGER_OPENNESS[this.shape][0][i];
  }

  /** 0-100 per finger, from the finger alone. */
  private rawFingers(q: Landmark[]): number[] {
    let s = this.number ? null : fingerScores(q, this.shape);
    s ??= FINGERS.map((_, i) => {
      const want = NUMBER_UP[this.gloss]?.[i];
      if (want === null || want === undefined) return 85;
      const past = i === 0
        ? Math.min(dist(q[4], q[9]) - 2, dist(q[4], q[5]) - 1.5)
        : (dist(q[0], q[4 + i * 4]) / dist(q[0], q[2 + i * 4]) - 1.12) * 3;
      return 60 + (want ? past : -past) * 90;
    });
    return s.map(v => Math.max(5, Math.min(100, v)));
  }

  // The colours must agree with the verdict: a right sign has no cold fingers, and
  // a hand that reads as something else always has one that says where to look.
  private scoreFingers(raw: number[], good: boolean, looksLike: string | null): number[] {
    const s = [...raw];
    if (good) return s.map(v => Math.max(72, v));
    if (looksLike && !this.number) { const i = tellingFinger(this.shape, looksLike); s[i] = Math.min(s[i], 35); }
    else if (s.every(v => v >= 70)) s[s.indexOf(Math.min(...s))] = 60;
    return s;
  }

  // J and Z: lock the starting handshape, then follow the fingertip.
  private motion(raw: Landmark[], aspect: number, now: number, good: boolean, match: number, looksLike: string | null, fingers: FingerState[], scores: number[], dt: number): Feedback {
    const base = { match, looksLike: null, fingers, scores };
    const pass = (): Feedback => ({ ...base, progress: 1, passed: true, headline: `That’s ${this.gloss}`, tip: '' });
    if (this.done) return pass();
    const tip = raw[this.gloss === 'J' ? 20 : 8];
    const size = Math.hypot((raw[9][0] - raw[0][0]) * aspect, raw[9][1] - raw[0][1]);

    if (!this.armed) {
      this.held = good ? this.held + dt : 0;
      if (this.held > 200) { this.armed = now; this.unit = Math.max(size, 0.05); this.path = []; }
      else {
        const a = good ? { headline: 'Hold it there', tip: '' } : this.advice(looksLike, fingers, normalizeHand(raw, aspect));
        return { ...base, looksLike, progress: 0, passed: false, ...a };
      }
    }
    if (now - this.armed > MOVE_TIMEOUT_MS) {
      this.armed = 0; this.held = 0;
      return { ...base, progress: 0, passed: false, headline: 'Let’s try that again', tip: `Start with the handshape, then draw the ${this.gloss} in one movement.` };
    }
    this.path.push({ x: (tip[0] * aspect) / this.unit, y: tip[1] / this.unit, t: now });
    const progress = this.gloss === 'J' ? traceJ(this.path) : traceZ(this.path);
    if (progress >= (this.level === 'easy' ? PASS.easy : 1)) { this.done = true; return pass(); }
    return { ...base, progress: 0.25 + progress * 0.75, passed: false, headline: 'Good start. Now move',
      tip: this.gloss === 'J' ? 'Swing your pinky down and round to draw the hook of a J.' : 'Draw a Z: across, down on a slant, and across again.' };
  }
  private unit = 1;
}

type P = { x: number; y: number };
// J: a clear stroke down, then a clear sideways hook.
export function traceJ(path: P[]): number {
  if (path.length < 2) return 0;
  const s = path[0];
  let low = 0;
  path.forEach((p, i) => { if (p.y > path[low].y) low = i; });
  const down = Math.min(1, (path[low].y - s.y) / 0.6);
  if (down < 1) return Math.max(0, down) * 0.5;
  const start = path.findIndex(p => p.y - s.y >= 0.4);
  const xs = path.slice(start).map(p => p.x);
  return 0.5 + 0.5 * Math.min(1, (Math.max(...xs) - Math.min(...xs)) / 0.4);
}
// Z: sideways, then back while dropping, then sideways again the first way.
export function traceZ(path: P[]): number {
  if (path.length < 2) return 0;
  const MIN = 0.45, strokes: { d: number; dy: number }[] = [];
  let from = path[0], far = path[0], dir = 0;
  for (const p of path) {
    if (!dir) { if (Math.abs(p.x - from.x) >= MIN) { dir = Math.sign(p.x - from.x); far = p; } continue; }
    if ((p.x - far.x) * dir > 0) far = p;
    else if ((far.x - p.x) * dir >= MIN) { strokes.push({ d: dir, dy: far.y - from.y }); from = far; far = p; dir = -dir; }
  }
  if (dir) strokes.push({ d: dir, dy: far.y - from.y });
  const ok = strokes.length >= 3 && strokes.some((s, i) => i > 0 && i < strokes.length - 1 && s.dy > 0.3);
  return ok ? 1 : Math.min(0.9, strokes.length / 3);
}
