import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Talk face to face: speech to text and text to speech | SignBridge',
  'A free page for a hearing person and a Deaf person to talk side by side. One speaks and it becomes text. The other types and it is read aloud.',
  '/conversation',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
