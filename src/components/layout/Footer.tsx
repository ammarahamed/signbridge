import Link from 'next/link';
import { asset } from '@/lib/asset';
import { COCOON, REPO } from '@/lib/site';

const MAIL = 'mailto:ammar@mycocoon.life?subject=SignBridge%3A%20I%20can%20help';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line pb-24 md:pb-10">
      <div className="wrap grid gap-8 py-10 md:grid-cols-[1.6fr_1fr]">
        <div>
          <h2 className="text-xl font-bold">Do you sign? Please correct us.</h2>
          <p className="mt-2 max-w-xl text-mute">
            SignBridge is an early project made by hearing people. If you are Deaf, or you teach or interpret,
            we want to hear what is wrong and what is missing. A teacher or a Deaf friend will always teach you more than an app.
          </p>
          <a href={MAIL} className="btn-quiet mt-4">Email us</a>
        </div>
        <ul className="grid content-start gap-2 text-mute sm:grid-cols-2 md:justify-self-end">
          <li><Link href="/learn" className="hover:text-paper">Lessons</Link></li>
          <li><Link href="/practice" className="hover:text-paper">Practice</Link></li>
          <li><Link href="/dictionary" className="hover:text-paper">Dictionary</Link></li>
          <li><Link href="/capture" className="hover:text-paper">Record a sign for us</Link></li>
          {COCOON && <li><a href="https://mycocoon.life/privacy" className="hover:text-paper">Privacy</a></li>}
          <li><a href={REPO} className="hover:text-paper">Source code</a></li>
          <li><a href={asset('/credits.txt')} className="hover:text-paper">Credits</a></li>
        </ul>
      </div>
      <p className="wrap text-sm text-mute">Free and open source, and made by <a href="https://mycocoon.life" className="underline underline-offset-4 hover:text-paper">Cocoon</a>.</p>
    </footer>
  );
}
