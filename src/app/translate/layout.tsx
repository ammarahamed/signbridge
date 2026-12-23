import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Text to fingerspelling in ASL, BSL and ISL | SignBridge',
  'Type a name or a word and watch it fingerspelled in American, British or Indian Sign Language, letter by letter, at the speed you choose.',
  '/translate',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
