'use client';

import { useEffect } from 'react';
import { CocoonBar } from '@/components/layout/CocoonBar';
import { Navbar } from '@/components/layout/Navbar';
import { COCOON } from '@/lib/site';
import { Footer } from '@/components/layout/Footer';
import { useProgressStore } from '@/lib/storage/progress-store';

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const hydrate = useProgressStore(s => s.hydrate);
  useEffect(() => { hydrate(); }, [hydrate]);

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold focus:text-[#062010]">Skip to content</a>
      {COCOON && <CocoonBar />}
      <Navbar />
      <main id="main" className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
