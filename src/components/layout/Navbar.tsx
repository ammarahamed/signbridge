'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Camera, ChartNoAxesColumn, Languages, MessagesSquare, Search } from 'lucide-react';

const links = [
  { href: '/learn', label: 'Learn', icon: BookOpen },
  { href: '/practice', label: 'Practice', icon: Camera },
  { href: '/translate', label: 'Translate', icon: Languages },
  { href: '/conversation', label: 'Talk', icon: MessagesSquare },
  { href: '/dictionary', label: 'Dictionary', icon: Search },
];

/** Top bar everywhere, with the tools moving to a thumb-reach bar on phones. */
export function Navbar() {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(href + '/');
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-ink">
        <div className="wrap flex h-14 items-center justify-between gap-4 md:h-16">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold">
            <span aria-hidden>🤟</span> SignBridge
          </Link>
          <nav aria-label="SignBridge" className="flex items-center gap-1">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
                className={`hidden rounded-lg px-3 py-2 font-medium transition-colors md:block ${active(href) ? 'bg-panel-2 text-accent' : 'text-mute hover:text-paper'}`}>
                {label}
              </Link>
            ))}
            <Link href="/progress" aria-current={active('/progress') ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium transition-colors ${active('/progress') ? 'bg-panel-2 text-accent' : 'text-mute hover:text-paper'}`}>
              <ChartNoAxesColumn className="h-5 w-5 md:hidden" aria-hidden /> Progress
            </Link>
          </nav>
        </div>
      </header>
      <nav aria-label="Tools" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-5">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 py-2 text-xs font-medium ${active(href) ? 'text-accent' : 'text-mute'}`}>
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
