'use client';

import { useMemo, useState } from 'react';
import { FlipHorizontal2, Pause, Play } from 'lucide-react';
import type { SignSequence } from '@/lib/signs/types';
import { HandCanvas } from './HandCanvas';

const SPEEDS = [1, 0.5, 0.25];

/** The cream stage a sign is shown on. Moving signs get pause and slow-motion. */
export function SignStage({ sign, tint, className = '' }: { sign: SignSequence; tint?: number[]; className?: string }) {
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [flip, setFlip] = useState(false);
  const moves = sign.duration > 0;
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-stage text-stage-ink ${className}`}>
      <HandCanvas poses={sign.poses} duration={sign.duration} playing={playing} speed={speed} tint={tint} flip={flip} interactive label={`The sign for ${sign.gloss}: ${sign.description}`} />
      <button onClick={() => setFlip(f => !f)} aria-pressed={flip} className="absolute right-3 top-3 flex h-10 items-center gap-2 rounded-lg px-3 bg-stage/85 text-sm font-semibold text-stage-ink hover:bg-stage">
        <FlipHorizontal2 className="h-4 w-4" aria-hidden /> {sign.twoHanded ? (flip ? 'As others see it' : 'As you see it') : flip ? 'As your mirror' : 'Facing you'}
      </button>
      {moves && (
        <div className="absolute bottom-3 left-3 flex gap-2">
          <button onClick={() => setPlaying(p => !p)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-stage-ink text-stage" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>
          <button onClick={() => setSpeed(v => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length])} className="h-10 rounded-lg bg-stage-ink px-3 text-sm font-semibold tabular-nums text-stage" aria-label={`Speed ${speed} times. Change speed`}>
            {speed}×
          </button>
        </div>
      )}
    </div>
  );
}

/** A small, still hand for grids and spelled words. */
export function HandThumb({ sign, className = '' }: { sign: SignSequence; className?: string }) {
  const poses = useMemo(() => sign.poses.slice(0, 1), [sign]);
  return <HandCanvas poses={poses} playing={false} label={`Hand signing ${sign.gloss}`} className={className} />;
}
