import { COCOON } from '@/lib/site';

/** A stock photo that lives on mycocoon.life and isn't part of this repository. Other builds show nothing. */
export function CocoonPhoto({ name, alt, className = '' }: { name: string; alt: string; className?: string }) {
  if (!COCOON) return null;
  // eslint-disable-next-line @next/next/no-img-element -- hosted outside this app, already sized
  return <img src={`/images/signbridge/${name}.jpg`} alt={alt} width={1400} height={933} loading="lazy" decoding="async" className={`rounded-2xl object-cover ${className}`} />;
}
