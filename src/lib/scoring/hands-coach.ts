import type { Landmark, SignSequence } from '@/lib/signs/types';
import { getSignsByCategory } from '@/lib/signs/sign-data';
import { Coach, isGraded, type Feedback } from './coach';
import { PairCoach, type PairFeedback } from './pair-coach';
import type { Level } from './level';

/** Signs the camera can follow: American letters and numbers by a trained model, British and Indian ones against the drawing. */
export const isTracked = (s: SignSequence) => isGraded(s) || (s.language !== 'asl' && (s.category === 'alphabet' || s.category === 'numbers'));
// One hand hides the other from the camera, or the hands merge into one shape. In
// tests on drawn hands these often failed when they were right.
const HIDDEN = new Set(['bsl-a', 'bsl-g', 'bsl-j', 'bsl-l', 'bsl-y', 'isl-g']);
export const isHidden = (s: SignSequence) => HIDDEN.has(s.id);

const LOST_MS = 250; // a hand that blinks out for less than this keeps its place

interface Slot { hand: Landmark[]; seen: number; live: boolean }
const wristGap = (a: Landmark[], b: Landmark[]) => [0, 5, 17].reduce((s, i) => s + Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]), 0) / 3;
const size = (h: Landmark[]) => Math.hypot(h[9][0] - h[0][0], h[9][1] - h[0][1]) || 0.01;
/** The tracker sometimes finds one hand twice. */
const same = (a: Landmark[], b: Landmark[]) => a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / 21 < 0.3 * Math.max(size(a), size(b));

/** Keeps the two hands apart from frame to frame, so each one has its own steady lines. */
export class TwoHands {
  private slots: (Slot | null)[] = [null, null];
  update(found: Landmark[][], now: number): (Landmark[] | null)[] {
    const hands = found.length > 1 && same(found[0], found[1]) ? [found[0]] : found.slice(0, 2);
    this.slots = this.slots.map(s => (s && now - s.seen <= LOST_MS ? { ...s, live: false } : null));
    const cost = (h: Landmark[], i: number) => (this.slots[i] ? wristGap(h, this.slots[i]!.hand) : 0.5);
    const swap = hands.length === 2 ? cost(hands[0], 1) + cost(hands[1], 0) < cost(hands[0], 0) + cost(hands[1], 1) : hands.length === 1 && cost(hands[0], 1) < cost(hands[0], 0);
    hands.forEach((hand, n) => { this.slots[swap ? 1 - n : n] = { hand, seen: now, live: true }; });
    // A blinked-out copy of the hand we still see isn't a second hand.
    const [a, b] = this.slots;
    if (a && b && !(a.live && b.live) && same(a.hand, b.hand)) this.slots = this.slots.map(s => (s!.live ? s : null));
    return this.slots.map(s => s?.hand ?? null);
  }
  clear() { this.slots = [null, null]; }
}

export interface HandsFeedback {
  match: number; progress: number; passed: boolean; headline: string; tip: string;
  /** 0-100 per finger for each place in `TwoHands`, for the camera lines. */
  hands: (number[] | null)[];
  /** Rows for the finger check: the hand being coached, or both hands of a two-handed sign. */
  rows: number[][];
  leftHanded?: boolean;
  /** 1 = needs fixing. Main drawn hand thumb..pinky, then the other hand. */
  tint: number[];
}

/** One coach for every sign. American letters are checked on either hand; other signs use both. */
export class HandsCoach {
  private readonly each: Coach[] | null;
  private readonly pair: PairCoach | null;
  private lead = 0;
  constructor(sign: SignSequence, level: Level = 'easy') {
    this.each = isGraded(sign) ? [new Coach(sign.gloss, level), new Coach(sign.gloss, level)] : null;
    this.pair = this.each ? null : new PairCoach(sign, getSignsByCategory(sign.language, sign.category), level);
  }

  /** What to say with nothing, or not enough, in view. */
  waiting() { return this.pair?.waiting(0) ?? { headline: 'Show your hand', tip: 'Hold it up so the whole hand is in the picture.' }; }
  lost() { this.each?.forEach(c => c.lost()); this.pair?.lost(); }

  update(hands: (Landmark[] | null)[], aspect: number, now: number): HandsFeedback {
    if (this.pair) {
      const at = hands.flatMap((h, i) => (h ? [i] : []));
      const f: PairFeedback = this.pair.update(at.map(i => hands[i]!), aspect, now);
      const out: (number[] | null)[] = hands.map(() => null);
      at.forEach((i, n) => { out[i] = f.hands[n]; });
      const rows = f.drawn.filter((v): v is number[] => !!v);
      return { ...f, hands: out, rows, tint: rows.flatMap(v => v.map(x => (x < 50 && !f.passed ? 1 : 0))) };
    }
    const all = hands.map((h, i): Feedback | null => { if (h) return this.each![i].update(h, aspect, now); this.each![i].lost(); return null; });
    // Coach the hand that is closest, and don't flit between them.
    const worth = (f: Feedback | null) => (f ? (f.passed ? 2 : Math.max(f.match, f.progress)) : -1);
    if (worth(all[1 - this.lead]) > worth(all[this.lead]) + (all[this.lead] ? 0.2 : 0)) this.lead = 1 - this.lead;
    const f = all[this.lead]!;
    return {
      match: f.match, progress: f.progress, passed: f.passed, headline: f.headline, tip: f.tip,
      hands: all.map(x => x?.scores ?? null), rows: [f.scores], tint: f.fingers.map(x => (x === 'fix' && !f.passed ? 1 : 0)),
    };
  }
}
