'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { getLanguage, getLesson } from '@/lib/signs/languages';
import { getSign } from '@/lib/signs/sign-data';
import { isGraded } from '@/lib/scoring/coach';
import { isTracked } from '@/lib/scoring/hands-coach';
import { TrackNote } from '@/components/tracking/TrackNote';
import { useProgressStore } from '@/lib/storage/progress-store';
import type { SignSequence } from '@/lib/signs/types';
import { HandCanvas } from '@/components/hand/HandCanvas';
import { SignStage } from '@/components/hand/SignStage';
import { DraftNote } from '@/components/ui/Language';
import { CoachCamera } from '@/components/tracking/CoachCamera';

const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
const QUESTIONS = 4;

export default function LessonClient({ lessonId }: { lessonId: string }) {
  const lesson = getLesson(lessonId);
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<string[]>([]);
  const stage = useRef<HTMLElement>(null);
  const [tint, setTint] = useState<number[]>([]);
  const [quiz, setQuiz] = useState<{ target: SignSequence; options: SignSequence[] }[] | null>(null);
  const record = useProgressStore(s => s.recordPractice);
  const complete = useProgressStore(s => s.completeLesson);

  if (!lesson) return <Message title="We can’t find that lesson"><Link href="/learn" className="btn-main">See all lessons</Link></Message>;
  const { course } = lesson;
  const language = getLanguage(course.language)!;
  const signs = lesson.signs.map(getSign).filter((s): s is SignSequence => !!s);
  const sign = signs[at];
  const last = at === signs.length - 1;
  const passed = done.includes(sign.id);
  const startQuiz = () => setQuiz(shuffle(signs).slice(0, QUESTIONS).map(target => ({
    target, options: shuffle([target, ...shuffle(signs.filter(s => s.id !== target.id)).slice(0, 3)]),
  })));
  const next = () => { if (last) startQuiz(); else setAt(at + 1); };
  const mark = (score: number) => {
    record(sign.id, score);
    setDone(d => (d.includes(sign.id) ? d : [...d, sign.id]));
  };

  const i = course.lessons.findIndex(l => l.id === lessonId);
  const following = course.lessons[i + 1];

  return (
    <div className="wrap py-6 lg:py-8">
      <Link href="/learn" className="inline-flex min-h-11 items-center gap-2 text-mute hover:text-paper"><ArrowLeft className="h-4 w-4" /> All lessons</Link>
      <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{language.nativeName}: {lesson.title}</h1>
      {language.unchecked && <DraftNote className="mt-3" />}

      {quiz ? (
        <Quiz questions={quiz} onRetry={startQuiz} onBack={() => setQuiz(null)} onFinish={() => complete(lessonId)}
          next={following ? { href: `/learn/${course.language}/${course.id}/${following.id}`, title: following.title } : null} />
      ) : (
        <>
          <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Signs in this lesson">
            {signs.map((s, k) => (
              <li key={s.id}>
                <button onClick={() => setAt(k)} aria-current={k === at} className="chip gap-1.5 font-bold">
                  {s.gloss}{done.includes(s.id) && <Check className="h-4 w-4" aria-label="done" />}
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-5 grid items-start gap-3 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-5">
            <section ref={stage} className="scroll-mt-20" aria-label={`How to sign ${sign.gloss}`}>
              <SignStage sign={sign} tint={isTracked(sign) ? tint : undefined} className="h-52 sm:h-80 lg:aspect-[4/3] lg:h-auto" />
            </section>
            {/* On phones a sign the camera follows keeps hand and camera together, with the words below. */}
            <section aria-label="In words" className={`lg:order-none lg:col-start-1 ${isTracked(sign) ? 'order-last' : ''}`}>
              <h2 className="text-3xl font-bold">{sign.gloss}</h2>
              {sign.location && <p className="mt-1 font-semibold text-accent">{sign.location}</p>}
              <p className="mt-1 text-lg leading-snug">{sign.description}</p>
              <p className="mt-1 text-mute">Remember it: {sign.mnemonic}</p>
            </section>
            <section aria-label="Your turn" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
              {isTracked(sign) ? (
                <>
                <CoachCamera sign={sign} onStart={() => { if (innerWidth < 1024) stage.current?.scrollIntoView({ behavior: 'smooth' }); }} onTint={setTint} onPass={mark} />
                {!isGraded(sign) && <TrackNote sign={sign} />}
                {!isGraded(sign) && !passed && <button className="btn-quiet mt-3" onClick={() => mark(0)}>I’ve practised it</button>}
                </>
              ) : (
                <div className="panel p-6">
                  <h2 className="text-2xl font-bold">Copy it in a mirror</h2>
                  <p className="mt-2 text-lg text-mute">
                    Where you make this sign, and the look on your face, matter as much as the hand. The camera can’t judge those yet, so check yourself.
                  </p>
                  <button className={`mt-5 ${passed ? 'btn-quiet' : 'btn-main'}`} disabled={passed} onClick={() => mark(0)}>
                    {passed ? <><Check className="h-5 w-5" /> Done</> : 'I’ve practised it'}
                  </button>
                </div>
              )}
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="text-mute">{at + 1} of {signs.length}</p>
                <button onClick={next} className={passed ? 'btn-main' : 'btn-quiet'}>
                  {last ? 'Finish with a quiz' : passed ? 'Next sign' : 'Skip for now'} <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Message({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <div className="wrap max-w-2xl py-20">
      <h1 className="text-3xl font-bold">{title}</h1>
      {text && <p className="mt-3 text-lg text-mute">{text}</p>}
      <div className="mt-6 flex flex-wrap gap-3">{children}</div>
    </div>
  );
}

function Quiz({ questions, next, onFinish, onRetry, onBack }: {
  questions: { target: SignSequence; options: SignSequence[] }[];
  next: { href: string; title: string } | null;
  onFinish: () => void; onRetry: () => void; onBack: () => void;
}) {
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const total = questions.length;
  const needed = total - 1; // one slip is fine

  if (i >= total) {
    return (
      <div className="mt-8 max-w-2xl">
        <h2 className="text-4xl font-bold">{right} of {total} right</h2>
        <p className="mt-3 text-lg text-mute">
          {right >= needed ? 'Lesson done. Come back tomorrow and try the same signs without looking at the hand first.' : `Get ${needed} right to finish the lesson. Look at the signs again, then have another go.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {right >= needed && <Link href={next?.href ?? '/learn'} className="btn-main">{next ? `Next: ${next.title}` : 'All lessons'} <ArrowRight className="h-5 w-5" /></Link>}
          <button onClick={() => { setI(0); setAnswer(null); setRight(0); onRetry(); }} className={right >= needed ? 'btn-quiet' : 'btn-main'}>Quiz again</button>
          <button onClick={onBack} className="btn-quiet">Back to the signs</button>
        </div>
      </div>
    );
  }

  const { target, options } = questions[i];
  const choose = (id: string) => { setAnswer(id); if (id === target.id) setRight(r => r + 1); };
  const advance = () => { if (i + 1 >= total && right >= needed) onFinish(); setAnswer(null); setI(i + 1); };
  return (
    <div className="mt-5 grid max-w-4xl gap-5 md:grid-cols-2">
      <div className="h-72 overflow-hidden rounded-2xl bg-stage md:h-96"><QuizHand sign={target} /></div>
      <div>
        <p className="text-mute">Question {i + 1} of {total}</p>
        <h2 className="mt-1 text-2xl font-bold">Which sign is this?</h2>
        {target.location && <p className="mt-1 text-mute">Signed here: {target.location.toLowerCase()}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {options.map(o => {
            const state = !answer ? '' : o.id === target.id ? 'border-accent bg-accent text-[#062010]' : o.id === answer ? 'border-fix text-fix' : 'opacity-60';
            return <button key={o.id} disabled={!!answer} onClick={() => choose(o.id)} className={`btn min-h-16 border border-line bg-panel text-xl hover:border-mute ${state}`}>{o.gloss}</button>;
          })}
        </div>
        <div className="mt-4 min-h-24" aria-live="polite">
          {answer && (
            <>
              <p className="text-lg font-semibold">{answer === target.id ? 'Yes.' : `It’s ${target.gloss}.`} <span className="font-normal text-mute">{target.mnemonic}</span></p>
              <button autoFocus onClick={advance} className="btn-main mt-3">{i + 1 < total ? 'Next question' : 'See how you did'} <ArrowRight className="h-5 w-5" /></button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// The label must not give the answer away.
function QuizHand({ sign }: { sign: SignSequence }) {
  return <HandCanvas poses={sign.poses} duration={sign.duration} interactive label="A hand making one of the signs from this lesson" />;
}
