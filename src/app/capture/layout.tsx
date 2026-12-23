import { pageMeta } from '@/lib/page-meta';

export const metadata = pageMeta(
  'Record a sign | SignBridge',
  'Deaf signers and teachers can record a hand shape with a camera and send it to help SignBridge grow.',
  '/capture',
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
