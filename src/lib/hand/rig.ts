import type { Landmark } from '@/lib/signs/types';
import MESH from './hand-mesh.json';

export type V3 = [number, number, number];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Joint positions of the sculpted hand at rest, in tracking order. */
export const REST = MESH.rest as V3[];

type M3 = number[]; // row-major 3x3
const mul = (a: M3, b: M3): M3 => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
export const app = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

/** Shortest turn that takes direction a to direction b. */
function swing(a: V3, b: V3): M3 {
  const v = cross(a, b), c = dot(a, b);
  if (c < -0.9999) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const k = 1 / (1 + c), [x, y, z] = v;
  return [c + x * x * k, x * y * k - z, x * z * k + y, x * y * k + z, c + y * y * k, y * z * k - x, x * z * k - y, y * z * k + x, c + z * z * k];
}
/** Axes of the palm: thumb side, up, out. */
export function palmFrame(j: V3[]): M3 {
  const mid = [0, 1, 2].map(k => (j[5][k] + j[9][k] + j[13][k] + j[17][k]) / 4) as V3;
  const y = unit(sub(mid, j[0])), a = sub(j[5], j[17]);
  const x = unit(sub(a, y.map(v => v * dot(a, y)) as V3)), z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
export const t3 = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const REST_INV = t3(palmFrame(REST));
export const palmSize = (j: V3[]) => { let s = 0; for (const k of [5, 9, 13, 17]) s += Math.hypot(...sub(j[k], j[0])); return s; };
export const REST_SIZE = palmSize(REST);

/**
 * Bend the skeleton to match tracked joints. Bones keep their own length, so a
 * noisy recording can turn a finger but never stretch it.
 * Returns 16 bone matrices (column-major 4x4) and the joints as drawn.
 */
export function solve(landmarks: Landmark[], out = new Float32Array(256)): { bones: Float32Array; joints: V3[] } {
  const j = landmarks as V3[];
  const size = palmSize(j) / REST_SIZE || 1;
  const palm = mul(palmFrame(j), REST_INV);
  const joints: V3[] = [];
  const put = (bone: number, r: M3, at: V3, restAt: V3) => {
    const o = app(r, restAt), k = bone * 16;
    for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) out[k + c * 4 + q] = r[q * 3 + c] * size;
    for (let q = 0; q < 3; q++) out[k + 12 + q] = at[q] - o[q] * size;
    out[k + 15] = 1;
  };
  const place = (i: number): V3 => app(palm, sub(REST[i], REST[0])).map((v, q) => v * size + j[0][q]) as V3;
  joints[0] = j[0];
  put(0, palm, j[0], REST[0]);
  for (let f = 0; f < 5; f++) {
    let r = palm, at = place(1 + f * 4);
    for (let s = 0; s < 3; s++) {
      const i = 1 + f * 4 + s, bone = sub(REST[i + 1], REST[i]);
      r = mul(swing(unit(app(r, bone)), unit(sub(j[i + 1], j[i]))), r);
      joints[i] = at;
      put(1 + f * 3 + s, r, at, REST[i]);
      at = app(r, bone).map((v, q) => v * size + at[q]) as V3;
    }
    joints[4 + f * 4] = at;
  }
  return { bones: out, joints };
}

export interface Skin { pos: Float32Array; tri: Uint16Array; bone: Uint8Array; weight: Float32Array }

const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Unpack the sculpt and round it off with one step of Loop subdivision. */
export function buildSkin(): Skin {
  const p16 = new Int16Array(bytes(MESH.pos).buffer), tri = new Uint16Array(bytes(MESH.tri).buffer);
  const b = bytes(MESH.bone), w = bytes(MESH.weight), n = p16.length / 3, C = 19;
  // Position and bone weights are smoothed together.
  const v = new Float64Array(n * C);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) v[i * C + k] = p16[i * 3 + k] / MESH.scale;
    for (let k = 0; k < 4; k++) v[i * C + 3 + b[i * 4 + k]] += w[i * 4 + k] / 255;
  }
  const edges = new Map<number, { a: number; b: number; far: number[]; id: number }>();
  const near: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  const edge = (a: number, c: number, far: number) => {
    const key = Math.min(a, c) * n + Math.max(a, c);
    let e = edges.get(key);
    if (!e) { e = { a, b: c, far: [], id: n + edges.size }; edges.set(key, e); near[a].add(c); near[c].add(a); }
    e.far.push(far);
    return e.id;
  };
  const faces: number[] = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, c, d] = [tri[t], tri[t + 1], tri[t + 2]];
    const x = edge(a, c, d), y = edge(c, d, a), z = edge(d, a, c);
    faces.push(a, x, z, x, c, y, z, y, d, x, y, z);
  }
  const m = n + edges.size, u = new Float64Array(m * C);
  for (let i = 0; i < n; i++) {
    const k = near[i].size, beta = k === 3 ? 3 / 16 : 3 / (8 * k);
    for (let c = 0; c < C; c++) { let s = 0; for (const q of near[i]) s += v[q * C + c]; u[i * C + c] = v[i * C + c] * (1 - k * beta) + s * beta; }
  }
  for (const e of edges.values()) for (let c = 0; c < C; c++) {
    u[e.id * C + c] = e.far.length === 2 ? (v[e.a * C + c] + v[e.b * C + c]) * 0.375 + (v[e.far[0] * C + c] + v[e.far[1] * C + c]) * 0.125 : (v[e.a * C + c] + v[e.b * C + c]) / 2;
  }
  const pos = new Float32Array(m * 3), bone = new Uint8Array(m * 4), weight = new Float32Array(m * 4);
  for (let i = 0; i < m; i++) {
    pos.set([u[i * C], u[i * C + 1], u[i * C + 2]], i * 3);
    const top = Array.from({ length: 16 }, (_, k) => k).sort((a, c) => u[i * C + 3 + c] - u[i * C + 3 + a]).slice(0, 4);
    const sum = top.reduce((s, k) => s + u[i * C + 3 + k], 0) || 1;
    bone.set(top, i * 4);
    weight.set(top.map(k => u[i * C + 3 + k] / sum), i * 4);
  }
  return { pos, tri: new Uint16Array(faces), bone, weight };
}
