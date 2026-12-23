import type { SignSequence } from '@/lib/signs/types';
import { isHidden } from '@/lib/scoring/hands-coach';

/** Says how far to trust the camera on British and Indian signs. */
export function TrackNote({ sign }: { sign: SignSequence }) {
  return (
    <p className="mt-3 text-mute">
      {isHidden(sign)
        ? `The camera struggles with ${sign.gloss}, because one hand hides the other. Trust the picture over the camera on this one.`
        : 'This is an early check. The camera compares your hands with our drawing, so trust a Deaf signer over it.'}
      {sign.twoHanded && ' Left-handed? Swap your hands over.'}
    </p>
  );
}
