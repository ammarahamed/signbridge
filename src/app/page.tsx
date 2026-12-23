'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HandCanvas } from '@/components/hand/HandCanvas';
import { HandThumb } from '@/components/hand/SignStage';
import { SpellPlayer } from '@/components/hand/SpellPlayer';
import { CocoonPhoto } from '@/components/ui/CocoonPhoto';
import { DraftNote, LanguagePicker, useLanguage } from '@/components/ui/Language';
import { isGraded } from '@/lib/scoring/coach';
import { getSign, getSignsByCategory } from '@/lib/signs/sign-data';
import { courses } from '@/lib/signs/languages';
import { translateToSigns } from '@/lib/signs/translate';

const M = getSign('asl-m')!;
const N = getSign('asl-n')!;
const RING = [0, 0, 0, 1, 0]; // the finger that separates M from N

const lessonFor = (id: string) => {
  const c = courses.find(c => c.lessons.some(l => l.signs.includes(id)))!;
  return `/learn/${c.language}/${c.id}/${c.lessons.find(l => l.signs.includes(id))!.id}`;
};

const more = [
  { href: '/learn', title: 'Learn', text: 'Short lessons in three sign languages, one hand shape at a time.' },
  { href: '/translate', title: 'Translate', text: 'Type a word and slow it down until you can read every letter.' },
  { href: '/conversation', title: 'Talk', text: 'Sit side by side. One of you speaks, the other types.' },
];

export default function HomePage() {
  const language = useLanguage();
  const letters = getSignsByCategory(language.id, 'alphabet');
  const [name, setName] = useState('');
  const word = name.trim() || 'hello you';
  const translation = useMemo(() => translateToSigns(word, true, language.id), [word, language.id]);

  return (
    <>
      <section className="wrap grid items-start gap-8 pt-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-16">
        <div className="lg:pt-6">
          <h1 className="text-[2.6rem] font-bold leading-[1.04] tracking-tight sm:text-6xl">Start with your own name.</h1>
          <p className="mt-5 max-w-lg text-lg text-mute sm:text-xl">
            Fingerspelling is how signers share names. Type yours and copy the hands. In American Sign Language, your camera checks each letter.
          </p>
          <LanguagePicker className="mt-7" />
          <label htmlFor="name" className="mt-5 block font-semibold">Your name</label>
          <input id="name" className="field mt-2 max-w-md" value={name} maxLength={14} autoComplete="off" placeholder="Type it here" onChange={e => setName(e.target.value)} />
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/learn" className="btn-main">Start lesson one <ArrowRight className="h-5 w-5" /></Link>
            <Link href="/practice" className="btn-quiet">Go to practice</Link>
          </div>
          <p className="mt-4 text-mute">Free. No sign-up.</p>
        </div>
        <SpellPlayer key={word + language.id} translation={translation} />
      </section>

      <section className="wrap mt-24">
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">It tells you which finger to move.</h2>
        <p className="mt-3 max-w-2xl text-lg text-mute">
          M and N differ by one finger. In practice, the coach names the letter your hand looks like and tells you the change to make.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-[1fr_1fr_1.1fr]">
          {[{ s: N, t: 'You signed', tint: RING }, { s: M, t: 'You wanted', tint: undefined }].map(({ s, t, tint }) => (
            <figure key={s.id} className="overflow-hidden rounded-2xl bg-stage text-stage-ink">
              <div className="h-64"><HandCanvas poses={s.poses} tint={tint} interactive label={`Hand signing ${s.gloss}`} /></div>
              <figcaption className="px-5 pb-4 text-lg font-semibold">{t} {s.gloss}</figcaption>
            </figure>
          ))}
          <div className="flex flex-col justify-between gap-6 rounded-2xl border border-line bg-panel p-6">
            <div>
              <p className="text-2xl font-bold">That looks like N</p>
              <p className="mt-2 text-lg text-mute">Bring one more finger over your thumb. M covers it with three.</p>
            </div>
            <div>
              <Link href="/practice?sign=asl-m" className="btn-main">Try M with your camera</Link>
              <p className="mt-3 text-sm text-mute">Your video stays on your device.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">The whole alphabet in {language.nativeName}</h2>
          <Link href="/dictionary" className="font-semibold text-accent underline-offset-4 hover:underline">Open the dictionary</Link>
        </div>
        {language.unchecked && <DraftNote className="mt-4" />}
        <ul className="mt-6 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-9">
          {letters.map(s => (
            <li key={s.id}>
              <Link href={isGraded(s) ? `/practice?sign=${s.id}` : lessonFor(s.id)} aria-label={`Practise ${s.gloss}`} className="block overflow-hidden rounded-xl bg-stage text-stage-ink transition-transform hover:-translate-y-1">
                <span className="block aspect-square"><HandThumb sign={s} /></span>
                <span className="block pb-1.5 text-center text-lg font-bold">{s.gloss}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap mt-24 grid gap-x-10 gap-y-8 md:grid-cols-3">
        {more.map(m => (
          <Link key={m.href} href={m.href} className="group border-t-2 border-line pt-5 transition-colors hover:border-accent">
            <h2 className="flex items-center gap-2 text-2xl font-bold">{m.title} <ArrowRight className="h-5 w-5 text-accent" aria-hidden /></h2>
            <p className="mt-2 text-lg text-mute">{m.text}</p>
          </Link>
        ))}
      </section>

      <section className="wrap mt-24 grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <CocoonPhoto name="hands-blue-shirt" alt="Someone in a blue shirt signing with a fist on an open palm" className="aspect-[3/2] w-full" />
        <div>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Three languages, not one.</h2>
          <p className="mt-3 text-lg text-mute">
            Sign language isn’t the same everywhere. American signers spell on one hand. British and Indian signers mostly use two. Learn the one people near you use.
          </p>
          <Link href="/learn" className="btn-quiet mt-5">Choose a language <ArrowRight className="h-5 w-5" /></Link>
        </div>
      </section>

      <section className="wrap mt-24 grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
        <h2 className="text-3xl font-bold tracking-tight">What it can’t teach you yet</h2>
        <p className="mt-3 max-w-3xl text-lg text-mute">
          Sign languages are full languages, with their own grammar, and much of the meaning is in the face and body.
          SignBridge covers hand shapes only. The British and Indian letters are an early version that no Deaf signer has checked yet.
          If you sign, we’d love your help.
        </p>
        </div>
        <CocoonPhoto name="talking-outside" alt="Two people outside, one signing to the other" className="aspect-[3/2] w-full" />
      </section>
    </>
  );
}
