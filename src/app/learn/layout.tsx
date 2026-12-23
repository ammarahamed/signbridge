import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Learn ASL, BSL and ISL free: alphabets and numbers | SignBridge',
  'Short, free lessons in American, British and Indian Sign Language. Learn the alphabet and the numbers 0 to 9, one sign at a time.',
  '/learn',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
