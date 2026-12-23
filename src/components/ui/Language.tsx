'use client';

import { signLanguages, getLanguage } from '@/lib/signs/languages';
import { useProgressStore } from '@/lib/storage/progress-store';

/** The sign language chosen on this device, and a way to change it. */
export function useLanguage() {
  const id = useProgressStore(s => s.preferredLanguage);
  return getLanguage(id) ?? signLanguages[0];
}

export function LanguagePicker({ className = '' }: { className?: string }) {
  const now = useLanguage();
  const set = useProgressStore(s => s.setLanguage);
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`} role="group" aria-label="Sign language">
      {signLanguages.map(l => (
        <button key={l.id} className="chip" aria-pressed={l.id === now.id} aria-label={l.name} onClick={() => set(l.id)}>
          {l.name.replace(' Sign Language', '')}
        </button>
      ))}
    </div>
  );
}

/** Shown wherever we teach signs that a Deaf signer hasn't checked yet. */
export function DraftNote({ className = '' }: { className?: string }) {
  return (
    <p className={`max-w-2xl rounded-xl border border-line bg-panel px-4 py-3 text-mute ${className}`}>
      <strong className="text-paper">Early version.</strong> We drew these signs from published charts and no Deaf signer has checked them yet. See a mistake?{' '}
      <a href="mailto:ammar@mycocoon.life?subject=SignBridge%3A%20a%20sign%20to%20fix" className="text-accent underline underline-offset-4">Tell us</a>.
    </p>
  );
}
