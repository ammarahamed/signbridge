import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Practise ASL fingerspelling with your camera | SignBridge',
  'Sign a letter to your camera and see what to fix, finger by finger. Free, no sign-up, and your video never leaves your device.',
  '/practice',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
