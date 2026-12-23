import type { Metadata } from 'next';
import { BASE_PATH } from './asset';
import { SITE_URL } from './site';

const ORIGIN = `${SITE_URL}${BASE_PATH}`;
const IMAGE = { url: `${ORIGIN}/og.png`, width: 1200, height: 630, alt: 'SignBridge, a free way to learn sign language' };

/** Title, description, canonical and share card for one page. */
export function pageMeta(title: string, description: string, path: string, index = true): Metadata {
  const url = `${ORIGIN}${path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(index ? {} : { robots: { index: false } }),
    openGraph: { title, description, url, siteName: 'SignBridge', type: 'website', images: [IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [IMAGE.url] },
  };
}
