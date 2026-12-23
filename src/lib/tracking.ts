import type { Landmark } from '@/lib/signs/types';

export interface HandTracker {
  detectForVideo(video: HTMLVideoElement, timestamp: number): {
    landmarks: { x: number; y: number; z: number }[][];
    /** 'Left' or 'Right' for each hand found: the person's own side, as long as the picture isn't mirrored. */
    handedness: { categoryName: string }[][];
  };
}

let tracker: Promise<HandTracker> | null = null;

/** MediaPipe hand tracker, loaded once. It runs on the device: no video is uploaded. */
export function loadTracker(): Promise<HandTracker> {
  tracker ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    // Pinned: '@latest' would let an upstream release break tracking in production.
    const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm');
    const make = (delegate: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    return (await make('GPU').catch(() => make('CPU'))) as HandTracker;
  })();
  tracker.catch(() => { tracker = null; }); // allow a retry
  return tracker;
}

export const toLandmarks = (l: { x: number; y: number; z: number }[]): Landmark[] => l.map(p => [p.x, p.y, p.z]);
