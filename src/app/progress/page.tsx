'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { achievements } from '@/lib/gamification/achievements';
import { getCoursesForLanguage } from '@/lib/signs/languages';
import { getSignsByLanguage } from '@/lib/signs/sign-data';
import { isGraded } from '@/lib/scoring/coach';
import { MASTERY_PASSES, useProgressStore } from '@/lib/storage/progress-store';
import { LanguagePicker, useLanguage } from '@/components/ui/Language';

export default function ProgressPage() {
  const p = useProgressStore();
  const language = useLanguage();
  const signs = getSignsByLanguage(language.id);
  const lessons = getCoursesForLanguage(language.id).flatMap(c => c.lessons.map(l => ({ ...l, href: `/learn/${language.id}/${c.id}/${l.id}` })));
  const learned = signs.filter(s => p.signsLearned[s.id]).length;
  const doneLessons = lessons.filter(l => p.lessonsCompleted.includes(l.id)).length;
  const up = lessons.find(l => !p.lessonsCompleted.includes(l.id));
  const stats = [
    { n: `${learned}/${signs.length}`, t: 'signs done at least once' },
    { n: `${doneLessons}/${lessons.length}`, t: 'lessons done' },
    { n: `${p.streakDays}`, t: p.streakDays === 1 ? 'day in a row' : 'days in a row' },
  ];

  return (
    <div className="wrap py-6 lg:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your progress</h1>
      <LanguagePicker className="mt-4" />
      <p className="mt-3 max-w-2xl text-lg text-mute">
        {learned ? 'Every sign you get right fills in below.' : 'Nothing here yet. Get your first letter right and it fills in below.'}
      </p>
      {up && <Link href={up.href} className="btn-main mt-5">{learned || doneLessons ? 'Next' : 'Start'}: {up.title}</Link>}

      <dl className="mt-8 grid gap-x-8 gap-y-4 border-y border-line py-5 sm:grid-cols-3">
        {stats.map(s => (
          <div key={s.t} className="flex items-baseline gap-3 sm:block">
            <dd className="text-3xl font-bold tabular-nums sm:text-4xl">{s.n}</dd>
            <dt className="text-mute">{s.t}</dt>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-2xl font-bold">Your signs</h2>
      <p className="text-mute">Three good goes and a sign is mastered.</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {signs.map(s => {
          const n = Math.min(MASTERY_PASSES, p.signsLearned[s.id]?.attempts ?? 0);
          const full = n >= MASTERY_PASSES;
          return (
            <li key={s.id}>
              <Link href={isGraded(s) ? `/practice?sign=${s.id}` : lessons.find(l => l.signs.includes(s.id))!.href} aria-label={`${s.gloss}: done ${n} of ${MASTERY_PASSES} times`}
                className={`flex min-h-14 min-w-12 flex-col items-center justify-center rounded-lg border px-3 font-bold ${full ? 'border-accent bg-accent text-[#062010]' : 'border-line bg-panel hover:bg-panel-2'}`}>
                {s.gloss}
                <span className="mt-1 flex gap-1" aria-hidden>
                  {Array.from({ length: MASTERY_PASSES }, (_, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < n ? (full ? 'bg-[#062010]' : 'bg-accent') : 'bg-line'}`} />)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-12 text-2xl font-bold">Milestones</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {achievements.map(a => {
          const got = p.achievements.includes(a.id);
          return (
            <li key={a.id} className="flex items-center gap-4 py-3">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${got ? 'border-accent bg-accent text-[#062010]' : 'border-line'}`}>{got && <Check className="h-4 w-4" aria-label="Reached" />}</span>
              <span><span className="font-semibold">{a.title}</span> <span className="block text-mute sm:ml-2 sm:inline">{a.description}</span></span>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-mute">Your progress is saved in this browser only. Clearing your browsing data removes it.</p>
    </div>
  );
}
