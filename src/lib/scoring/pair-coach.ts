import type { Landmark, SignPose, SignSequence } from '@/lib/signs/types';
import { palmFrame, solve, sub, app, t3, type V3 } from '@/lib/hand/rig';
import { dist, normalizeHand } from './letter-model';
import { HOLD_MS, PASS, scale, type Level } from './level';

// Checks British and Indian signs by comparing the hands on camera with the hands
// we drew. Nothing here is learned from real signers: it measures the shape of each
// hand, which way it is turned, and where the two hands meet, then asks which sign
// in the set is nearest. It is only as right as the drawings in two-handed.ts.

export interface PairFeedback {
  match: number; progress: number; passed: boolean;
  headline: string; tip: string;
  /** 0-100 per finger (thumb first) for each hand passed in, or null if it isn't part of the sign. */
  hands: (number[] | null)[];
  /** The same scores for the drawn hands: main hand, then the other. */
  drawn: (number[] | null)[];
  /** The signer leads with the left hand, so the drawn right hand is their left. */
  leftHanded: boolean;
}

const REACH: Record<Level, number> = { easy: 1.45, exact: 1.2 };   // how far off, in finger-bone lengths, still counts as the sign. Each is where CLOSENESS reads that level's PASS
const CLOSENESS: [number, number][] = [[0.3, 1], [1.2, 0.85], [2.2, 0.65], [4.2, 0]]; // how far off, to the score shown
const MARGIN: Record<Level, number> = { easy: 0.25, exact: 0.15 }; // how much nearer another sign may be before it wins
const START_MS = 200, END_MS = 120, MOVE_TIMEOUT_MS = 4000, SMOOTH_MS = 120;
const FIX_BELOW = 50;
const NAMES = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];
const STEP_GAP: Record<Level, number> = { easy: 0.1, exact: 0.25 }; // a moving sign must clearly be at its start, then clearly at its end
const CLOSE = 2;       // hands nearer than this are working together
const TILTS = [0, -0.3, 0.3];

type Hand = Landmark[];
interface Template { id: string; gloss: string; hands: Hand[]; touch: [number, number][] }

const flipX = (h: Hand): Hand => h.map(([x, y, z]) => [-x, y, z]);
const boneScale = (h: Hand) => {
  let s = 0;
  for (let f = 0; f < 5; f++) for (let k = 0; k < 4; k++) s += dist(h[k ? f * 4 + k : 0], h[f * 4 + k + 1]);
  return s / 20 || 1;
};
const scaled = (h: Hand, s: number): Hand => h.map(p => [p[0] / s, p[1] / s, p[2] / s]);

function template(sign: SignSequence, pose: SignPose): Template {
  const a = pose.secondHandLandmarks ? pose.landmarks : solve(pose.landmarks).joints as Hand;
  const hands = pose.secondHandLandmarks ? [a, pose.secondHandLandmarks] : [a];
  const s = boneScale(a), t = hands.map(h => scaled(h, s));
  const touch: [number, number][] = [];
  if (t[1]) {
    // The three closest pairs of joints say where the hands meet.
    const all: [number, number, number][] = [];
    t[0].forEach((p, i) => t[1].forEach((q, j) => all.push([dist(p, q), i, j])));
    all.sort((x, y) => x[0] - y[0]).slice(0, 3).forEach(([, i, j]) => touch.push([i, j]));
  }
  return { id: sign.id, gloss: sign.gloss, hands: t, touch };
}

/** Mean joint distance after lining up the middles. Depth from one camera is rough, so it counts less. */
function apart(a: Hand, b: Hand): number {
  const m = [0, 1, 2].map(k => a.reduce((s, p, i) => s + p[k] - b[i][k], 0) / 21);
  return Math.sqrt(a.reduce((s, p, i) => s + (p[0] - b[i][0] - m[0]) ** 2 + (p[1] - b[i][1] - m[1]) ** 2 + 0.16 * (p[2] - b[i][2] - m[2]) ** 2, 0) / 21);
}
const tilt = (h: Hand, r: number): Hand => { const c = Math.cos(r), s = Math.sin(r); return h.map(([x, y, z]) => [x * c - y * s, x * s + y * c, z]); };

/** Smallest distance between two hands on camera, in finger-bone lengths. */
function gap(raw: Hand[], aspect: number): number {
  const s = (boneScale(raw[0].map(([x, y, z]) => [x * aspect, y, z * aspect])) + boneScale(raw[1].map(([x, y, z]) => [x * aspect, y, z * aspect]))) / 2;
  let g = Infinity;
  for (const p of raw[0]) for (const q of raw[1]) g = Math.min(g, Math.hypot((p[0] - q[0]) * aspect, p[1] - q[1]) / s);
  return g;
}

interface Fit { error: number; shape: number[]; meet: number; order: number[]; mirrored: boolean }

/** How far the hands seen are from a template, trying both hands and left-handed signers. `keep` stops a symmetrical sign flicking between the two. */
function fit(views: Hand[][], t: Template, keep?: { order: number[]; mirrored: boolean }): Fit {
  let best: Fit | null = null, low = Infinity;
  const need = t.hands.length;
  const orders = need === 2 ? [[0, 1], [1, 0]] : views[0].map((_, i) => [i]);
  views.forEach((view, v) => {
    for (const order of orders) {
      const h = order.map(i => view[i]);
      const shape = t.hands.map((q, i) => apart(h[i], q));
      const meet = t.touch.length
        ? t.touch.reduce((s, [i, j]) => s + Math.hypot(h[0][i][0] - h[1][j][0] - t.hands[0][i][0] + t.hands[1][j][0], h[0][i][1] - h[1][j][1] - t.hands[0][i][1] + t.hands[1][j][1]), 0) / t.touch.length
        : 0;
      const error = Math.sqrt(shape.reduce((s, e) => s + e * e, 0) / need + (meet * 0.7) ** 2);
      const mirrored = v % 2 === 1, cost = error + (keep && (keep.mirrored !== mirrored || keep.order[0] !== order[0]) ? 0.12 : 0);
      if (cost < low) { low = cost; best = { error, shape, meet, order, mirrored }; }
    }
  });
  return best!;
}

/** Fingers measured from the palm, so only the hand's own shape counts. */
function fingers(h: Hand): V3[] {
  const inv = t3(palmFrame(h));
  return h.map(p => app(inv, sub(p, h[0])));
}
function fingerScores(seen: Hand, want: Hand): number[] {
  const a = fingers(seen), b = fingers(want);
  return NAMES.map((_, f) => {
    const d = Math.sqrt([2, 3, 4].reduce((s, k) => s + dist(a[f * 4 + k], b[f * 4 + k]) ** 2, 0) / 3);
    return Math.max(5, 100 * Math.pow(0.7, (d / 1.05) ** 2));
  });
}
const openness = (h: Hand, f: number) => dist(h[1 + f * 4], h[4 + f * 4]);

export class PairCoach {
  private readonly steps: Template[];
  private readonly others: Template[];
  private readonly two: boolean;
  private keep: { order: number[]; mirrored: boolean } | undefined;
  private smooth: number | null = null;
  private heat: number[][] = [];
  private last = 0; private held = 0; private step = 0; private since = 0; private done = false;

  /** `set` is every sign this one could be confused with. */
  constructor(readonly sign: SignSequence, set: SignSequence[], private readonly level: Level = 'easy') {
    this.two = sign.twoHanded;
    const { poses } = sign;
    this.steps = (poses.length > 1 ? [poses[0], poses[poses.length - 1]] : [poses[0]]).map(p => template(sign, p));
    // Moving letters count too, by how they start, unless they start as this sign does (I and J in BSL).
    this.others = set.filter(s => s.id !== sign.id && s.twoHanded === this.two).map(s => template(s, s.poses[0]))
      .filter(o => fit([this.steps[0].hands], o).error > 0.3);
  }

  lost() { this.keep = undefined; this.smooth = null; this.heat = []; this.held = 0; if (!this.done) this.step = 0; }

  waiting(count: number): { headline: string; tip: string } {
    if (!this.two) return { headline: 'Show your hand', tip: 'Hold it up so the whole hand is in the picture.' };
    return count
      ? { headline: 'I can see one hand', tip: 'Move your hands apart until lines appear on both, then bring them together slowly.' }
      : { headline: 'Show both hands', tip: 'Start with your hands apart, then bring them together to make the sign.' };
  }

  update(raw: Landmark[][], aspect: number, now: number): PairFeedback {
    const none = raw.map(() => null);
    const over = { match: 1, progress: 1, passed: true, headline: `That matches ${this.sign.gloss}`, tip: '', hands: none, drawn: [], leftHanded: false };
    if (raw.length < (this.two ? 2 : 1)) {
      this.lost();
      if (this.done) return over;
      return { match: 0, progress: 0, passed: false, ...this.waiting(raw.length), hands: none, drawn: [], leftHanded: false };
    }
    // One hand is drawn as the camera sees it, two as the signer sees them.
    const s = raw.reduce((t, h) => t + boneScale(h.map(([x, y, z]) => [x * aspect, y, z * aspect])), 0) / raw.length;
    const seen = raw.map(h => this.two
      ? h.map(([x, y, z]) => [(-x * aspect) / s, -y / s, (z * aspect) / s] as Landmark)
      : normalizeHand(h, aspect).map(([x, y, z]) => [x, y, -z] as Landmark));
    const views = TILTS.flatMap(r => { const v = seen.map(h => tilt(h, r)); return [v, v.map(flipX)]; });

    // Two hands working together are never a one-handed sign. A spare hand off to the side is fine.
    if (!this.two && raw.length > 1 && gap(raw, aspect) < CLOSE) {
      this.lost();
      if (this.done) return over;
      return { match: 0, progress: 0, passed: false, headline: 'This one uses one hand', tip: 'Take your other hand out of the way.', hands: none, drawn: [], leftHanded: false };
    }
    const want = this.steps[this.step], f = fit(views, want, this.keep);
    this.keep = f;
    const dt = this.last ? Math.min(200, now - this.last) : 0;
    this.last = now;
    const k = this.smooth === null ? 1 : 1 - Math.exp(-dt / SMOOTH_MS);
    this.smooth = this.smooth === null ? f.error : this.smooth + (f.error - this.smooth) * k;
    let near = Infinity, rival = '';
    for (const o of this.others) { const e = fit(views, o).error; if (e < near) { near = e; rival = o.gloss; } }
    const margin = MARGIN[this.level];
    // A moving sign may share its start with another letter, so only its path tells them apart.
    const clear = this.steps.length > 1 ? f.error < fit(views, this.steps[1 - this.step]).error - STEP_GAP[this.level] : f.error <= near + margin;
    const good = this.smooth <= REACH[this.level] && clear;
    // The number shown must agree with the verdict: when another sign fits better, it drops well below the pass mark.
    const close = scale(this.smooth, CLOSENESS);
    const rivalry = clear ? 0.01 : 0.08 + 0.4 * Math.min(1, Math.max(0, f.error - near - margin));
    const match = good ? close : Math.min(close, PASS[this.level] - rivalry);

    const now5 = f.order.map((i, n) => {
      const h = f.mirrored ? flipX(seen[i]) : seen[i];
      const v = fingerScores(scaled(h, boneScale(h)), want.hands[n]);
      return good ? v.map(x => Math.max(72, x)) : v;
    });
    this.heat = now5.map((v, n) => (this.heat[n] ? this.heat[n].map((o, i) => o + (v[i] - o) * k) : v));
    const drawn = this.heat.map(v => v.map(Math.round));
    const hands: (number[] | null)[] = none.slice();
    f.order.forEach((i, n) => { hands[i] = drawn[n]; });
    const base = { match, hands, drawn, leftHanded: f.mirrored };

    const lastStep = this.steps.length - 1;
    if (!this.done) {
      this.held = good ? this.held + dt : Math.max(0, this.held - dt);
      if (!lastStep) this.done = this.held >= HOLD_MS[this.level];
      else if (this.step === 0 && this.held >= START_MS) { this.step = 1; this.held = 0; this.since = now; this.smooth = null; }
      else if (this.step === 1 && this.held >= END_MS) this.done = true;
      else if (this.step === 1 && now - this.since > MOVE_TIMEOUT_MS) {
        this.step = 0; this.held = 0; this.smooth = null;
        return { ...base, progress: 0, passed: false, headline: 'Let’s try that again', tip: 'Start as the picture starts, then make the whole movement.' };
      }
    }
    if (this.done) return { ...base, progress: 1, passed: true, headline: `That matches ${this.sign.gloss}`, tip: '' };
    if (lastStep && this.step === 1) return { ...base, progress: 0.5, passed: false, headline: 'Good start. Now move', tip: 'Follow the movement in the picture to the end.' };
    if (good) return { ...base, progress: lastStep ? 0.25 : this.held / HOLD_MS[this.level], passed: false, headline: 'Hold it there', tip: '' };
    return { ...base, progress: this.held / HOLD_MS[this.level], passed: false, ...this.advice(f, seen, want, near < 0.8 && near + margin < f.error ? rival : '') };
  }

  private advice(f: Fit, seen: Hand[], want: Template, rival: string): { headline: string; tip: string } {
    const headline = rival ? `That looks closer to ${rival}` : 'Not quite yet';
    // Which hand to talk about: the signer's own right or left.
    const side = (n: number) => (!this.two ? 'your' : (n === 0) !== f.mirrored ? 'your right' : 'your left');
    let low = FIX_BELOW, at: [number, number] | null = null;
    this.heat.forEach((v, n) => v.forEach((x, i) => { if (x < low) { low = x; at = [n, i]; } }));
    if (at) {
      const [n, i] = at as [number, number], h = seen[f.order[n]], gap = openness(scaled(h, boneScale(h)), i) - openness(want.hands[n], i);
      const who = `${side(n)} ${NAMES[i]}`;
      return { headline, tip: Math.abs(gap) < 0.45 ? `Move ${who} to match the picture.` : i === 0 ? (gap < 0 ? `Move ${who} out.` : `Tuck ${who} in.`) : `${gap < 0 ? 'Straighten' : 'Curl'} ${who}.` };
    }
    const turned = f.shape.indexOf(Math.max(...f.shape));
    if (f.meet > f.shape[turned] && this.two) return { headline, tip: f.meet > 2.5 ? 'Good shapes. Now bring your hands together.' : 'Good shapes. Now match where your hands touch in the picture.' };
    return { headline, tip: `Turn ${side(turned)} hand to match the picture.` };
  }
}
