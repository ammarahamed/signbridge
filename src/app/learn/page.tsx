'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { getCoursesForLanguage } from '@/lib/signs/languages';
import { getSign } from '@/lib/signs/sign-data';
import { useProgressStore } from '@/lib/storage/progress-store';
import { HandThumb } from '@/components/hand/SignStage';
import { CocoonPhoto } from '@/components/ui/CocoonPhoto';
import { DraftNote, LanguagePicker, useLanguage } from '@/components/ui/Language';


export default function LearnPage() {
  const language = useLanguage();
  const courses = getCoursesForLanguage(language.id);
  const lessons = courses.flatMap(c => c.lessons.map(l => ({ ...l, href: `/learn/${language.id}/${c.id}/${l.id}` })));
  const completed = useProgressStore(s => s.lessonsCompleted);
  const learned = useProgressStore(s => s.signsLearned);
  const up = lessons.find(l => !completed.includes(l.id));

  return (
    <div className="wrap py-6 lg:py-10">
      <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <LanguagePicker />
          <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">Learn {language.name}</h1>
          <p className="mt-3 max-w-2xl text-lg text-mute">
            {language.unchecked ? 'Look at the hands, copy them, and let the camera compare yours with the picture.' : 'Look at the hand, copy it, and let the camera check you.'} Each lesson ends with four quick questions.
          </p>
          {up && <Link href={up.href} className="btn-main mt-5">{lessons.some(l => completed.includes(l.id)) ? 'Continue' : 'Start'} with {up.title}</Link>}
          {language.unchecked && <DraftNote className="mt-6" />}
        </div>
        <CocoonPhoto name="hands-black-coat" alt="Two hands making a sign in front of a black coat" className="hidden aspect-[3/2] w-full lg:block" />
      </div>

      {courses.map(c => (
        <section key={c.id} className="mt-12">
          <h2 className="text-2xl font-bold">{c.title}</h2>
          <p className="text-mute">{c.description}</p>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {c.lessons.map(l => {
              const signs = l.signs.map(id => getSign(id)!);
              const got = signs.filter(s => learned[s.id]).length;
              const done = completed.includes(l.id);
              return (
                <li key={l.id}>
                  <Link href={`/learn/${language.id}/${c.id}/${l.id}`} className={`panel block h-full p-4 transition-colors hover:bg-panel-2 ${l.id === up?.id ? 'border-accent' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold">{l.title}</h3>
                        <p className="text-mute">{l.description}</p>
                      </div>
                      <span className={`flex shrink-0 items-center gap-1 font-medium ${done ? 'text-accent' : 'text-mute'}`}>
                        {done ? <><Check className="h-5 w-5" /> Done</> : `${got}/${signs.length}`}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-8 gap-1.5" aria-hidden>
                      {signs.map(s => <span key={s.id} className="aspect-square overflow-hidden rounded-lg bg-stage"><HandThumb sign={s} /></span>)}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="mt-12 border-t border-line pt-6">
        <h2 className="text-xl font-bold">Other sign languages</h2>
        <p className="mt-2 max-w-2xl text-mute">American, British and Indian Sign Language are separate languages, so learn the one used where you live. We’d like to add Sri Lankan Sign Language next, with Deaf signers.</p>
      </section>
    </div>
  );
}
