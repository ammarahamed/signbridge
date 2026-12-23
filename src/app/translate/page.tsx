'use client';

import { useEffect, useMemo, useState } from 'react';
import { translateToSigns } from '@/lib/signs/translate';
import { SpellPlayer } from '@/components/hand/SpellPlayer';
import { DraftNote, LanguagePicker, useLanguage } from '@/components/ui/Language';

const EXAMPLES = ['Colombo', 'Good morning', 'Thank you', '2027'];

export default function TranslatePage() {
  const language = useLanguage();
  const words = language.id === 'asl'; // only ASL has signs for whole words so far
  const [text, setText] = useState('Hello Sam');
  const [spellAll, setSpellAll] = useState(false);
  const [phrase, setPhrase] = useState(text);
  useEffect(() => { const t = setTimeout(() => setPhrase(text.trim()), 450); return () => clearTimeout(t); }, [text]);
  const translation = useMemo(() => translateToSigns(phrase, spellAll, language.id), [phrase, spellAll, language.id]);

  return (
    <div className="wrap py-6 lg:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Translate</h1>
      <LanguagePicker className="mt-4" />
      <div className="mt-6 grid items-start gap-6 lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <label htmlFor="text" className="font-semibold">Type a name or a short phrase</label>
          <textarea id="text" className="field mt-2 resize-none" rows={2} maxLength={120} value={text} onChange={e => setText(e.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map(x => <button key={x} className="chip" onClick={() => setText(x)}>{x}</button>)}
          </div>
          {words && <label className="mt-5 flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={spellAll} onChange={e => setSpellAll(e.target.checked)} className="h-5 w-5 accent-[#1dda63]" />
            Spell every word, even ones with their own sign
          </label>}
          {language.unchecked && <DraftNote className="mt-5" />}
          {translation.unsupported.length > 0 && <p className="mt-2 text-mute">Left out, as there is no sign for: {translation.unsupported.join(' ')}</p>}
        </div>
        {translation.steps.length ? (
          <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1"><SpellPlayer key={phrase + spellAll + language.id} translation={translation} /></div>
        ) : (
          <div className="flex aspect-[4/3] lg:col-start-2 lg:row-span-2 lg:row-start-1 items-center justify-center rounded-2xl border border-line p-6 text-center text-lg text-mute">Type something and the hands appear here.</div>
        )}
          <p className="max-w-md lg:col-start-1 border-t border-line pt-4 text-mute">
            This spells words one letter at a time. Signers do that for names and places. A full sentence in {language.nativeName} uses its own signs and its own word order, which this page can’t do.
          </p>
      </div>
    </div>
  );
}
