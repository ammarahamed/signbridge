'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Shuffle } from 'lucide-react';
import { getSign, getSignsByCategory } from '@/lib/signs/sign-data';
import { isGraded } from '@/lib/scoring/coach';
import { isTracked } from '@/lib/scoring/hands-coach';
import { TrackNote } from '@/components/tracking/TrackNote';
import { MASTERY_PASSES, useProgressStore } from '@/lib/storage/progress-store';
import { SignStage } from '@/components/hand/SignStage';
import { DraftNote, LanguagePicker, useLanguage } from '@/components/ui/Language';
import { CoachCamera } from '@/components/tracking/CoachCamera';

const SETS = [
  { id: 'alphabet', label: 'Letters' },
  { id: 'numbers', label: 'Numbers' },
];

export default function PracticePage() {
  const language = useLanguage();
  // Until someone picks a sign, start with A in their own sign language.
  const [chosen, setId] = useState<string | null>(null);
  const id = chosen ?? `${language.id}-a`, sign = getSign(id)!;
  const signs = useMemo(() => getSignsByCategory(sign.language, sign.category), [sign]);
  const [tint, setTint] = useState<number[]>([]);
  const [passed, setPassed] = useState(false);
  const learned = useProgressStore(s => s.signsLearned);
  const record = useProgressStore(s => s.recordPractice);

  // Links elsewhere open a given sign: /practice?sign=asl-m
  useEffect(() => {
    const s = getSign(new URLSearchParams(location.search).get('sign') ?? '');
    // The page is pre-built, so the address is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s && isTracked(s)) setId(s.id);
  }, []);

  const pick = (next: string | null) => { setPassed(false); setId(next); };
  const next = () => pick(signs[(signs.findIndex(s => s.id === id) + 1) % signs.length].id);
  const random = () => {
    const rest = signs.filter(s => s.id !== id);
    // Prefer signs that still need work.
    const weak = rest.filter(s => !learned[s.id]?.mastered);
    const pool = weak.length ? weak : rest;
    pick(pool[Math.floor(Math.random() * pool.length)].id);
  };
  const stage = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  // Keep the chosen letter in view on phones, without moving the page itself.
  useEffect(() => {
    const row = strip.current, b = row?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (row && b) row.scrollTo({ left: b.offsetLeft - row.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2 });
  }, [id]);
  const goes = learned[id]?.attempts ?? 0;

  return (
    <div className="wrap py-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Practice</h1>
        <div className="flex flex-wrap gap-2">
          {SETS.map(s => (
            <button key={s.id} className="chip" aria-pressed={sign.category === s.id} onClick={() => pick(getSignsByCategory(sign.language, s.id)[0].id)}>{s.label}</button>
          ))}
          <button className="chip gap-2" onClick={random}><Shuffle className="h-4 w-4" /> Pick one for me</button>
        </div>
      </div>
      <LanguagePicker className="mt-4" shown={sign.language} onPick={() => pick(null)} />
      {!isGraded(sign) && <DraftNote className="mt-4" />}
      <div className="strip mt-4 flex gap-1 overflow-x-auto" ref={strip} role="group" aria-label="Choose a sign">
        {signs.map(s => {
          const n = learned[s.id]?.attempts ?? 0;
          return (
            <button key={s.id} className="chip relative w-11 shrink-0 px-0 text-base font-bold lg:w-auto lg:min-w-0 lg:max-w-12 lg:flex-1 lg:shrink" aria-pressed={s.id === id} onClick={() => pick(s.id)}
              aria-label={`${s.gloss}${n ? `, right ${n} ${n === 1 ? 'time' : 'times'}` : ''}`}>
              {s.gloss}
              {n > 0 && s.id !== id && <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ${n >= MASTERY_PASSES ? 'bg-accent' : 'border border-accent'}`} />}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid items-start gap-3 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-5">
        <section ref={stage} className="scroll-mt-20" aria-label={`How to sign ${sign.gloss}`}>
          <SignStage sign={sign} tint={tint} className="h-52 sm:h-80 lg:aspect-[4/3] lg:h-auto" />
        </section>
        <section aria-label="Your camera" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <CoachCamera sign={sign} onStart={() => { if (innerWidth < 1024) stage.current?.scrollIntoView({ behavior: 'smooth' }); }} onTint={setTint} onPass={score => { setPassed(true); record(id, score); }} />
          {!isGraded(sign) && <TrackNote sign={sign} />}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-mute">
              {goes >= MASTERY_PASSES ? <span className="flex items-center gap-2 text-accent"><Check className="h-5 w-5" /> You know this one</span>
                : goes > 0 ? `Right ${goes} of ${MASTERY_PASSES} times` : `Get it right ${MASTERY_PASSES} times to master it`}
            </p>
            <button className={passed ? 'btn-main' : 'btn-quiet'} onClick={next}>Next sign <ArrowRight className="h-5 w-5" /></button>
          </div>
        </section>
          <div className="flex items-start gap-5 lg:col-start-1">
            <p className="text-5xl font-bold leading-none sm:text-6xl">{sign.gloss}</p>
            <div>
              <p className="text-lg leading-snug">{sign.description}</p>
              <p className="mt-1 text-mute">Remember it: {sign.mnemonic}</p>
            </div>
          </div>
      </div>
    </div>
  );
}
