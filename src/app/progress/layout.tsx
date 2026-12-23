import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Your progress | SignBridge',
  'See which signs you have right, your practice streak and your next lesson. Saved only in your browser.',
  '/progress',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
