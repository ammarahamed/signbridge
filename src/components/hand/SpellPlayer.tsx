'use client';

import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { Translation } from '@/lib/signs/translate';
import { framePoses } from '@/lib/hand/renderer';
import { HandCanvas } from './HandCanvas';
import { HandThumb } from './SignStage';

const SPEEDS = [0.5, 1, 1.5];
const LETTER_MS = 1000;
const MAX_THUMBS = 36;

/** Plays a phrase sign by sign. Give it a `key` per phrase to start again. */
export function SpellPlayer({ translation }: { translation: Translation }) {
  const { steps, words } = translation;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const frame = useMemo(() => framePoses(steps.flatMap(s => s.sign.poses)), [steps]);
  const step = steps[Math.min(at, steps.length - 1)];
  const last = at >= steps.length - 1;

  useEffect(() => {
    if (!playing || !step) return;
    const wordEnd = steps[at + 1] && steps[at + 1].wordIndex !== step.wordIndex;
    const ms = (Math.max(LETTER_MS, step.sign.duration + 450) + (wordEnd ? 400 : 0)) / speed;
    const t = setTimeout(() => (last ? setPlaying(false) : setAt(at + 1)), ms);
    return () => clearTimeout(t);
  }, [playing, at, speed, step, steps, last]);

  if (!step) return null;
  const go = (i: number) => { setPlaying(false); setAt(i); };
  let n = 0;
  return (
    <div>
      <div className="relative aspect-square max-h-[27rem] w-full overflow-hidden rounded-2xl bg-stage text-stage-ink sm:aspect-[4/3]">
        <HandCanvas poses={step.sign.poses} duration={step.sign.duration} speed={speed} frame={frame} label={`Hand signing ${step.label}`} />
        <p className="pointer-events-none absolute left-4 top-3 text-4xl font-bold" aria-live="off">{step.label}</p>
        {step.sign.location && <p className="absolute right-4 top-4 rounded-lg bg-stage-ink px-3 py-1.5 text-sm font-medium text-stage">{step.sign.location}</p>}
        <p className="pointer-events-none absolute right-3 top-3 rounded-lg bg-stage/85 px-2 py-1 text-sm font-semibold">{step.sign.twoHanded ? 'As you see it' : 'Facing you'}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn-main" onClick={() => { if (last && !playing) setAt(0); setPlaying(p => !p); }}>
          {playing ? <><Pause className="h-5 w-5" /> Pause</> : last ? <><RotateCcw className="h-5 w-5" /> Play again</> : <><Play className="h-5 w-5" /> Play</>}
        </button>
        <div className="flex gap-1" role="group" aria-label="Speed">
          {SPEEDS.map(s => <button key={s} className="chip tabular-nums" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3">
        {words.filter(w => w.steps.length).map((w, wi) => (
          <div key={wi} className="flex flex-wrap gap-1.5">
            {w.steps.map(s => {
              const i = n++;
              const on = i === at;
              return (
                <button key={i} onClick={() => go(i)} aria-current={on} aria-label={`Show ${s.label}`}
                  className={`overflow-hidden rounded-lg border-2 text-stage-ink ${on ? 'border-accent bg-stage' : 'border-transparent bg-stage/85 hover:bg-stage'}`}>
                  {steps.length <= MAX_THUMBS && <span className="block h-14 w-14"><HandThumb sign={s.sign} /></span>}
                  <span className="block px-2 pb-1 text-sm font-bold">{s.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
