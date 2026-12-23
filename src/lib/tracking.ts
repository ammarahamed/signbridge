import type { Landmark } from '@/lib/signs/types';

type Found = {
  landmarks: { x: number; y: number; z: number }[][];
  /** 'Left' or 'Right' for each hand found: the person's own side, as long as the picture isn't mirrored. */
  handedness: { categoryName: string }[][];
};
export interface HandTracker {
  detectForVideo(video: HTMLVideoElement, timestamp: number): Found;
  setOptions(o: object): Promise<void>;
}
interface HandFinder { detect(image: HTMLCanvasElement): Found }

// Pinned: '@latest' would let an upstream release break tracking in production.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function make<T>(options: object): Promise<T> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM);
  const build = (delegate: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, ...options });
  return (await build('GPU').catch(() => build('CPU'))) as unknown as T;
}

const sure = (n: number) => ({ minHandDetectionConfidence: n, minHandPresenceConfidence: n, minTrackingConfidence: n });
let tracker: Promise<HandTracker> | null = null;
let level = 0.5;

/** MediaPipe hand tracker, loaded once. It runs on the device: no video is uploaded. */
export function loadTracker(): Promise<HandTracker> {
  tracker ??= make<HandTracker>({ runningMode: 'VIDEO', numHands: 2, ...sure(level) });
  tracker.catch(() => { tracker = null; }); // allow a retry
  return tracker;
}
/** Hands that touch are harder to see, so two-handed signs accept a less certain hand. */
export async function expectHands(count: 1 | 2) {
  const want = count === 2 ? 0.3 : 0.5;
  if (want === level) return;
  level = want;
  await (await loadTracker()).setOptions(sure(want));
}

let finder: Promise<HandFinder> | null = null;
const loadFinder = () => {
  finder ??= make<HandFinder>({ runningMode: 'IMAGE', numHands: 1, ...sure(0.3) });
  finder.catch(() => { finder = null; });
  return finder;
};

const span = (h: Landmark[], w: number, t: number) => Math.hypot((h[9][0] - h[0][0]) * w, (h[9][1] - h[0][1]) * t) + Math.hypot((h[5][0] - h[17][0]) * w, (h[5][1] - h[17][1]) * t);

/**
 * When touching hands leave the tracker with only one, paint over the hand it has
 * and look again. What's left in the picture is the other hand.
 */
export class SecondLook {
  private find: HandFinder | null = null;
  private last = 0;
  private canvas: HTMLCanvasElement | null = null;
  async load() { this.find = await loadFinder(); }

  /** The missing hand, or null. Looks at most every 90 ms, to leave time for the tracker. */
  look(video: HTMLVideoElement, seen: Landmark[], now: number): Landmark[] | null {
    if (!this.find || now - this.last < 90) return null;
    this.last = now;
    const c = (this.canvas ??= document.createElement('canvas')), w = (c.width = 640), h = (c.height = Math.round((640 * video.videoHeight) / video.videoWidth));
    const g = c.getContext('2d')!, size = span(seen, w, h), to = (i: number, first: boolean) => g[first ? 'moveTo' : 'lineTo'](seen[i][0] * w, seen[i][1] * h);
    g.drawImage(video, 0, 0, w, h);
    g.fillStyle = g.strokeStyle = '#777';
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = size * 0.2;
    g.beginPath();
    [0, 1, 5, 9, 13, 17].forEach((j, k) => to(j, !k));
    g.closePath(); g.fill(); g.stroke();
    for (let f = 0; f < 5; f++) { g.beginPath(); for (let k = 1; k < 5; k++) to(f * 4 + k, k === 1); g.stroke(); }
    const found = this.find.detect(c).landmarks[0];
    if (!found) return null;
    // It must be about as big as the first hand and close by, or it's a face or a cushion.
    const other = toLandmarks(found), ratio = span(other, w, h) / size;
    const away = Math.hypot((other[9][0] - seen[9][0]) * w, (other[9][1] - seen[9][1]) * h) / size;
    return ratio > 0.45 && ratio < 2.2 && away < 4 ? other : null;
  }
}

export const toLandmarks = (l: { x: number; y: number; z: number }[]): Landmark[] => l.map(p => [p.x, p.y, p.z]);
