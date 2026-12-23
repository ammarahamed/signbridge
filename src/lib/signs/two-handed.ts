import type { Landmark, SignPose } from './types';
import handPoses from '@/lib/hand/hand-poses.json';
import { REST_SIZE, app, cross, dot, palmFrame, palmSize, solve, sub, t3, unit, type V3 } from '@/lib/hand/rig';

// Two-handed signs, built from the recorded one-handed shapes. Each sign says how
// both hands are turned and where they touch, so a wrong contact point is a
// one-line fix. Everything is written from the signer's own side: x right, y up,
// z towards the signer. The right hand is the active one.

const POSES = handPoses as unknown as Record<string, Landmark[]>;

/** Joints in the hand's own axes (thumb side, fingers, out of the palm), wrist at 0. */
function local(name: string): V3[] {
  const j = solve(POSES[name]).joints, size = palmSize(j) / REST_SIZE, inv = t3(palmFrame(j));
  return j.map(p => app(inv, sub(p, j[0])).map(v => v / size) as V3);
}
/** A shape with some fingers (0 thumb .. 4 pinky) taken from another. */
function mix(base: V3[], from: Record<number, V3[]>): V3[] {
  return base.map((p, i) => (i ? from[Math.floor((i - 1) / 4)]?.[i] : undefined) ?? p);
}

/** Give the pinky the bend that `shape`'s index finger has. */
const asPinky = (shape: V3[]): V3[] => shape.map((p, i) => (i >= 17 ? add(shape[17] as Landmark, sub(shape[i - 12], shape[5])) : p));
/** Swing the thumb up towards the fingers. */
const raiseThumb = (shape: V3[], turn: number): V3[] => shape.map((p, i) => {
  if (i < 3 || i > 4) return p;
  const c = Math.cos(turn), s = Math.sin(turn), [x, y, z] = sub(p, shape[2]);
  return add(shape[2] as Landmark, [x * c - y * s, x * s + y * c, z]);
});
/** Turn a whole finger sideways at its knuckle. */
const splay = (shape: V3[], finger: number, turn: number): V3[] => shape.map((p, i) => {
  const k = 1 + finger * 4;
  if (i <= k || i > k + 3) return p;
  const c = Math.cos(turn), s = Math.sin(turn), [x, y, z] = sub(p, shape[k]);
  return add(shape[k] as Landmark, [x * c - y * s, x * s + y * c, z]);
});
function add(a: Landmark, b: V3): V3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

const point = local('1'), open = local('5'), four = local('B'), okay = local('F'), cee = local('C');
const two = mix(local('U'), { 1: four, 2: four });
export const SHAPES = {
  point, open,
  fist: local('S'),
  flat: mix(four, { 0: open }),
  /** Index finger and thumb meet in a circle, the rest curled away. */
  ring: mix(point, { 0: okay, 1: okay }),
  /** Index finger and thumb make an open curve, the rest curled away. */
  curve: mix(point, { 0: cee, 1: cee }),
  two,
  three: mix(local('W'), { 1: four, 2: four, 3: four }),
  /** A V that lies flat, for laying on a palm. */
  veeFlat: splay(splay(two, 1, -0.25), 2, 0.25),
  vee: local('V'),
  hook: local('X'),
  pinky: local('I'),
  pinkyHook: mix(local('S'), { 4: asPinky(local('X')) }),
  ell: local('L'),
  thumb: mix(local('S'), { 0: open }),
  /** Index finger and thumb both up, like the sides of a U. */
  ewe: raiseThumb(local('L'), 0.75),
  /** Everything but the pinky. */
  nine: mix(local('W'), { 0: open }),
};
export type Shape = keyof typeof SHAPES;

export interface Hand {
  shape: Shape;
  /** Which way the fingers point, and which way the palm faces. */
  up: V3; palm: V3;
}
/** Turn a hand and put joint `at` on the point `to`. */
export function place(side: 'left' | 'right', h: Hand, at: number, to: V3): Landmark[] {
  const y = unit(h.up), z = unit(sub(h.palm, y.map(v => v * dot(h.palm, y)) as V3)), s = side === 'right' ? 1 : -1;
  const x = cross(y, z).map(v => v * s);
  const turned = SHAPES[h.shape].map(p => [0, 1, 2].map(k => x[k] * p[0] + y[k] * p[1] + z[k] * p[2]) as V3);
  const o = turned[at];
  return turned.map(p => [p[0] - o[0] + to[0], p[1] - o[1] + to[1], p[2] - o[2] + to[2]]);
}

export const pair = (right: Landmark[], left: Landmark[], timestamp = 0): SignPose =>
  ({ landmarks: right, secondHandLandmarks: left, timestamp, handedness: 'both' });

interface Contact { left: Hand; right: Hand; /** Joint of the right hand that touches. */ at: number; /** Joint of the left hand it touches. */ on: number; /** Nudge from that joint. */ by?: V3 }
const still = (c: Contact): SignPose[] => {
  const l = place('left', c.left, 0, [0, 0, 0]);
  return [pair(place('right', c.right, c.at, add(l[c.on], c.by ?? [0, 0, 0])), l)];
};
/** The right hand slides through points on the left one. */
const slide = (left: Hand, right: Hand, at: number, stops: [number, V3][], ms: number): SignPose[] => {
  const l = place('left', left, 0, [0, 0, 0]);
  const way = [stops[0], ...stops, stops[stops.length - 1]];
  return way.map(([on, by], i) => pair(place('right', right, at, add(l[on], by)), l, Math.round((i * ms) / (way.length - 1))));
};

// Hands that come up again and again.
const PALM: Hand = { shape: 'open', up: [0.45, 1, 0], palm: [0, 0, 1] };
const FLAT_PALM: Hand = { ...PALM, shape: 'flat' };
const UP: Hand = { shape: 'point', up: [0.12, 1, 0], palm: [0.75, 0, 0.5] };
const TOUCH: Hand = { shape: 'point', up: [-0.8, 0.62, -0.25], palm: [-0.2, -0.45, -1] };
const ACROSS: Hand = { shape: 'point', up: [-0.65, 0.8, 0], palm: [0, 0, -1] };

const touch = (finger: number) => still({ left: PALM, right: TOUCH, at: 8, on: 4 + finger * 4, by: [0.12, 0.05, 0.3] });
const onPalm = (shape: Shape, at = 12, palm: V3 = ACROSS.palm) => still({ left: FLAT_PALM, right: { shape, up: [-0.62, 0.8, -0.1], palm }, at, on: 9, by: [0.05, 0.05, 0.75] });

export const TWO_HANDED = {
  touchThumb: touch(0), touchIndex: touch(1), touchMiddle: touch(2), touchRing: touch(3), touchPinky: touch(4),
  rings: still({ left: { shape: 'ring', up: [0.25, 1, 0], palm: [0.9, 0, 0.45] }, right: { shape: 'ring', up: [-0.25, 1, 0], palm: [-0.9, 0, 0.45] }, at: 8, on: 8, by: [0.35, 0, 0] }),
  poleCurve: still({ left: UP, right: { shape: 'curve', up: [-0.5, 1, 0], palm: [-0.9, -0.2, 0.4] }, at: 8, on: 8, by: [0.3, -0.1, 0] }),
  crossTwos: still({ left: { shape: 'two', up: [0.8, 0.75, 0], palm: [0, 0, 1] }, right: { shape: 'two', up: [-0.8, 0.75, 0], palm: [0, 0, -1] }, at: 7, on: 7, by: [0.1, 0, 0.45] }),
  fists: still({ left: { shape: 'fist', up: [1, 0.15, 0], palm: [0, 0, 1] }, right: { shape: 'fist', up: [-1, 0.15, 0], palm: [0, 0, 1] }, at: 9, on: 9, by: [-1.9, 1.75, 0] }),
  sweep: slide(FLAT_PALM, { shape: 'flat', up: [-0.75, 0.7, 0], palm: [0, 0, -1] }, 12, [[9, [-0.4, 0.1, 0.6]], [12, [0.3, 0.9, 0.6]]], 1300),
  hookDown: slide(PALM, TOUCH, 8, [[12, [0.1, 0.05, 0.3]], [9, [0, 0, 0.4]], [0, [0.1, 1, 0.5]], [1, [0, 0.4, 0.5]]], 1700),
  poleHook: still({ left: UP, right: { shape: 'hook', up: [-0.9, 0.35, 0], palm: [0, -0.3, -1] }, at: 7, on: 6, by: [0.4, 0, 0.1] }),
  oneOnPalm: onPalm('point', 8), twoOnPalm: onPalm('two'), threeOnPalm: onPalm('three'), veeOnPalm: onPalm('veeFlat'), hookOnPalm: onPalm('hook', 8, [-0.9, -0.5, -0.4]),
  poleRing: still({ left: UP, right: { shape: 'ring', up: [-0.45, 1, 0], palm: [-0.9, -0.2, 0.4] }, at: 8, on: 8, by: [0.3, 0, 0] }),
  ringHook: still({ left: { shape: 'ring', up: [0.5, 1, 0], palm: [0.9, 0, 0.45] }, right: { shape: 'hook', up: [-0.55, 0.85, 0], palm: [-0.9, -0.4, -0.3] }, at: 7, on: 4, by: [0.15, -0.35, 0.3] }),
  pinkies: still({ left: { shape: 'pinkyHook', up: [0.9, 0.25, 0.2], palm: [-0.2, 0.8, 0.5] }, right: { shape: 'pinkyHook', up: [-0.9, 0.35, 0.1], palm: [-0.3, -0.8, 0.45] }, at: 19, on: 19, by: [-0.3, 0.05, 0.1] }),
  palmEdge: still({ left: FLAT_PALM, right: TOUCH, at: 8, on: 17, by: [0, -0.9, 0.2] }),
  weave: still({ left: { shape: 'open', up: [0.7, 0.8, 0], palm: [0.2, 0, 1] }, right: { shape: 'open', up: [-0.7, 0.8, 0], palm: [-0.2, 0, 1] }, at: 10, on: 10, by: [0, 0, 0.3] }),
  crossOnes: still({ left: { shape: 'point', up: [0.75, 0.8, 0], palm: [0.2, 0, 1] }, right: { shape: 'point', up: [-0.75, 0.8, 0], palm: [0, 0, -1] }, at: 7, on: 7, by: [0, 0, 0.45] }),
  crotch: still({ left: { ...FLAT_PALM, up: [0.05, 1, 0] }, right: TOUCH, at: 8, on: 2, by: [0, 0.4, 0.4] }),
  tipsOnPalm: still({ left: { shape: 'flat', up: [0, 1, 0], palm: [1, 0, 0.25] }, right: { shape: 'flat', up: [-1, 0, 0], palm: [0, -1, 0.1] }, at: 12, on: 9, by: [0.45, -0.7, 0] }),
  // Shapes only Indian Sign Language uses.
  thumbTips: still({ left: { shape: 'thumb', up: [-0.15, 1, 0], palm: [-0.2, 0, -1] }, right: { shape: 'thumb', up: [0.15, 1, 0], palm: [0.2, 0, -1] }, at: 4, on: 4, by: [0.25, 0, 0] }),
  indexTips: still({ left: { ...UP, up: [0.35, 1, 0] }, right: { shape: 'point', up: [-0.85, 0.6, 0], palm: [-0.4, -0.45, -1] }, at: 8, on: 8, by: [0.22, 0.08, 0.1] }),
  traceJ: slide({ shape: 'ell', up: [1, 0.1, 0], palm: [0, 0, 1] }, { shape: 'point', up: [-0.6, 0.8, -0.3], palm: [0, -0.3, -1] }, 8, [[8, [0, 0.1, 0.35]], [5, [0.2, 0.25, 0.45]], [3, [0.15, 0, 0.4]], [4, [0.1, 0.1, 0.35]]], 1700),
  bar: still({ left: UP, right: { shape: 'point', up: [-1, 0.05, 0], palm: [0, -0.3, -1] }, at: 7, on: 8, by: [0, 0.3, 0] }),
  fork: still({ left: { shape: 'ell', up: [-0.45, 1, 0], palm: [0, 0, -1] }, right: { shape: 'point', up: [-0.55, 0.85, -0.1], palm: [0, 0, -1] }, at: 8, on: 2, by: [0, 0.6, 0.35] }),
};

/** One hand, held up to face the person watching. */
export const facing = (shape: Shape, up: V3 = [0, 1, 0], palm: V3 = [0, 0, 1]): Landmark[] => place('right', { shape, up, palm }, 0, [0, 0, 0]);
