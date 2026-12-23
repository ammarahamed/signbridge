'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Heart, Search, X } from 'lucide-react';
import { getSignsByLanguage } from '@/lib/signs/sign-data';
import { isGraded } from '@/lib/scoring/coach';
import { useProgressStore } from '@/lib/storage/progress-store';
import { HandThumb, SignStage } from '@/components/hand/SignStage';
import { DraftNote, LanguagePicker, useLanguage } from '@/components/ui/Language';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'alphabet', label: 'Letters' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'greetings', label: 'Words' },
  { id: 'saved', label: 'Saved' },
];

export default function DictionaryPage() {
  const language = useLanguage();
  const all = useMemo(() => getSignsByLanguage(language.id), [language.id]);
  const filters = FILTERS.filter(f => f.id === 'all' || f.id === 'saved' || all.some(s => s.category === f.id));
  const [q, setQ] = useState('');
  const [wanted, setFilter] = useState('all');
  const filter = filters.some(f => f.id === wanted) ? wanted : 'all';
  const [openId, setOpenId] = useState<string | null>(null);
  const favorites = useProgressStore(s => s.favorites);
  const toggle = useProgressStore(s => s.toggleFavorite);
  const dialog = useRef<HTMLDialogElement>(null);

  const signs = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter(s =>
      (filter === 'all' || (filter === 'saved' ? favorites.includes(s.id) : s.category === filter)) &&
      (!t || s.gloss.toLowerCase() === t || (t.length > 1 && `${s.gloss} ${s.description}`.toLowerCase().includes(t))));
  }, [all, q, filter, favorites]);

  const open = all.find(s => s.id === openId);
  useEffect(() => {
    const d = dialog.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  const step = (n: number) => {
    const list = signs.length ? signs : all;
    setOpenId(list[(list.findIndex(s => s.id === openId) + n + list.length) % list.length].id);
  };

  return (
    <div className="wrap py-6 lg:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Dictionary</h1>
      <LanguagePicker className="mt-4" />
      {language.unchecked && <DraftNote className="mt-4" />}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" aria-hidden />
          <input type="search" aria-label="Search signs" className="field pl-12" value={q} onChange={e => setQ(e.target.value)} placeholder="Letter, number or word" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
          {filters.map(f => <button key={f.id} className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
      </div>

      {signs.length ? (
        <ul className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3 lg:grid-cols-7">
          {signs.map(s => (
            <li key={s.id}>
              <button onClick={() => setOpenId(s.id)} className="relative block w-full overflow-hidden rounded-xl bg-stage text-stage-ink transition-transform hover:-translate-y-1">
                <span className="block aspect-square"><HandThumb sign={s} /></span>
                <span className="block truncate px-1 pb-2 text-center text-lg font-bold">{s.gloss}</span>
                {favorites.includes(s.id) && <Heart className="absolute right-2 top-2 h-4 w-4 fill-current" aria-label="Saved" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10 max-w-lg text-lg text-mute">
          {filter === 'saved' && !q ? 'Nothing saved yet. Open a sign and choose Save.'
            : <>We don’t have a sign for that yet. You can <Link href="/translate" className="text-accent underline underline-offset-4">spell it out</Link> instead.</>}
        </p>
      )}

      <dialog ref={dialog} onClose={() => setOpenId(null)} onClick={e => { if (e.target === dialog.current) setOpenId(null); }}
        aria-label={open ? `The sign for ${open.gloss}` : undefined}
        className="m-auto max-h-[94dvh] w-[min(44rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-panel p-0 text-paper backdrop:bg-black/75">
        {open && (
          <div>
            <div className="flex items-center justify-between gap-3 p-4 pb-3">
              <h2 className="text-3xl font-bold">{open.gloss}</h2>
              <button onClick={() => setOpenId(null)} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-panel-2" aria-label="Close"><X className="h-6 w-6" /></button>
            </div>
            <SignStage key={open.id} sign={open} className="mx-4 h-64 sm:h-96" />
            <div className="p-4">
              {open.location && <p className="font-semibold text-accent">{open.location}</p>}
              <p className="text-lg leading-snug">{open.description}</p>
              <p className="mt-1 text-mute">Remember it: {open.mnemonic}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {isGraded(open) && <Link href={`/practice?sign=${open.id}`} className="btn-main">Practise it</Link>}
                <button className="btn-quiet" aria-pressed={favorites.includes(open.id)} onClick={() => toggle(open.id)}>
                  <Heart className={`h-5 w-5 ${favorites.includes(open.id) ? 'fill-current' : ''}`} /> {favorites.includes(open.id) ? 'Saved' : 'Save'}
                </button>
                <div className="ml-auto flex gap-2">
                  <button className="btn-quiet px-3" onClick={() => step(-1)} aria-label="Previous sign"><ArrowLeft className="h-5 w-5" /></button>
                  <button className="btn-quiet px-3" onClick={() => step(1)} aria-label="Next sign"><ArrowRight className="h-5 w-5" /></button>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
