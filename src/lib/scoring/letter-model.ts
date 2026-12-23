import type { Landmark } from '@/lib/signs/types';
import data from './letter-model.json';

// A small neural network (one hidden layer) that names the ASL handshape in a
// single frame. Trained on about 2,100 recordings of real people signing, from
// the MIT-licensed ASL Now! dataset, captured with the same MediaPipe tracker
// used here. It includes a "none" class, so a relaxed or in-between hand isn't
// forced into a letter. Feature order must stay in step with the training code.

const model = data as unknown as {
  classes: string[];
  W: number[][][]; // [layer][output][input]
  b: number[][];
  open: Record<string, [number[], number[]]>;
  /** Per finger: usual joint positions, usual spread, how far most people stray. */
  shape: Record<string, [number[][], number[][], number[]]>;
};
export const CLASSES = model.classes;
export const FINGER_OPENNESS = model.open;

const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],[0,17],[17,18],[18,19],[19,20]];
export const dist = (a: Landmark, b: Landmark) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Raw tracker output → wrist at origin, y up, square pixels, average bone length 1. */
export function normalizeHand(raw: Landmark[], aspect: number): Landmark[] {
  const [wx, wy, wz] = raw[0];
  const q = raw.map(([x, y, z]) => [(x - wx) * aspect, -(y - wy), (z - wz) * aspect] as Landmark);
  const s = BONES.reduce((t, [a, b]) => t + dist(q[a], q[b]), 0) / BONES.length || 1;
  return q.map(([x, y, z]) => [x / s, y / s, z / s] as Landmark);
}

function features(q: Landmark[]): number[] {
  const f: number[] = [];
  for (let i = 1; i < 21; i++) f.push(q[i][0] / 2, q[i][1] / 2, q[i][2] / 2);
  for (let j = 5; j < 21; j++) f.push(dist(q[4], q[j]) / 2);
  const tips = [4, 8, 12, 16, 20];
  for (let i = 1; i < 5; i++) for (let j = i + 1; j < 5; j++) f.push(dist(q[tips[i]], q[tips[j]]) / 2);
  for (const t of tips) f.push(dist(q[0], q[t]) / 2);
  for (const [m, t] of [[5, 8], [9, 12], [13, 16], [17, 20]]) f.push(dist(q[m], q[t]) / 2);
  return f;
}

const FINGER_JOINTS = [[2, 3, 4], [6, 7, 8], [10, 11, 12], [14, 15, 16], [18, 19, 20]];
/** Finger joints measured from the palm, so the camera angle drops out. */
function fromPalm(q: Landmark[], mirror: boolean): number[][] {
  const h = mirror ? q.map(([x, y, z]) => [-x, y, z]) : q;
  const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map(n => n / l); };
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const up = unit([0, 1, 2].map(k => (h[5][k] + h[9][k] + h[13][k] + h[17][k]) / 4 - h[0][k]));
  const a = [0, 1, 2].map(k => h[5][k] - h[17][k]), t = dot(a, up);
  const x = unit(a.map((v, k) => v - up[k] * t));
  const out = [x[1] * up[2] - x[2] * up[1], x[2] * up[0] - x[0] * up[2], x[0] * up[1] - x[1] * up[0]];
  return FINGER_JOINTS.map(js => js.flatMap(j => [dot(x, h[j] as number[]), dot(up, h[j] as number[]), dot(out, h[j] as number[])]));
}
/** 0-100 for each finger (thumb first): how close it sits to where real signers hold it. */
export function fingerScores(q: Landmark[], shape: string): number[] | null {
  const s = model.shape[shape];
  if (!s) return null;
  const [usual, spread, stray] = s;
  // Works for either hand: score both ways round and keep the better fit.
  const [a, b] = [false, true].map(m => fromPalm(q, m).map((f, i) =>
    Math.sqrt(f.reduce((t, v, k) => t + ((v - usual[i][k]) / spread[i][k]) ** 2, 0) / f.length) / stray[i]));
  const sum = (v: number[]) => v.reduce((t, n) => t + n, 0);
  return (sum(a) <= sum(b) ? a : b).map(d => 100 * Math.pow(0.7, d * d));
}
/** The finger that differs most between two letters. */
export function tellingFinger(a: string, b: string): number {
  const A = model.shape[a], B = model.shape[b];
  if (!A || !B) return 0;
  const gap = A[0].map((f, i) => f.reduce((t, v, k) => t + ((v - B[0][i][k]) / A[1][i][k]) ** 2, 0));
  return gap.indexOf(Math.max(...gap));
}

/** Probability of each class for one normalised hand. */
export function classify(hand: Landmark[]): number[] {
  let a = features(hand);
  model.W.forEach((W, l) => {
    const last = l === model.W.length - 1;
    a = W.map((row, i) => {
      let s = model.b[l][i];
      for (let k = 0; k < row.length; k++) s += row[k] * a[k];
      return last ? s : Math.max(0, s);
    });
  });
  const m = Math.max(...a);
  const e = a.map(v => Math.exp(v - m));
  const t = e.reduce((x, y) => x + y, 0);
  return e.map(v => v / t);
}
