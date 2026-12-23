import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Sign dictionary: ASL, BSL and ISL letters and numbers | SignBridge',
  'Look up the hand shape for every letter and the numbers 0 to 9 in American, British and Indian Sign Language. Turn each hand to see it from any side.',
  '/dictionary',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
