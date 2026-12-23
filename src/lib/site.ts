// Cocoon's own website build sets NEXT_PUBLIC_COCOON=1 (npm run build:cocoon).
// Every other build has no analytics or ad tags and no Cocoon navigation bar.
export const COCOON = process.env.NEXT_PUBLIC_COCOON === '1';

/** Where this copy is hosted, without the /signbridge path. Used in page links and share cards. */
export const SITE_URL = COCOON ? 'https://mycocoon.life' : process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const REPO = 'https://github.com/ammarahamed/signbridge';
