export const brand = {
  name: 'The Index',
  fullName: 'The Index by Lumière',
  tagline: 'The charts for film, TV, books and games.',
  operator:'Lumiere Media',
  founder:'Chris James',
  contactEmail:'contact@lumiereindex.com',
  privacyEmail:'privacy@lumiereindex.com',
  domain: 'lumiereindex.com',
  description: 'Weekly charts for films, TV shows, books and games, and the actors and musicians behind them. Ranked from real data, updated every day.',
} as const;

export function siteURL(value = process.env.NEXT_PUBLIC_SITE_URL): URL {
  const url = new URL(value || `https://${brand.domain}`);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin without credentials.',
    );
  }
  if (url.pathname !== '/' || url.search || url.hash)
    throw new Error('NEXT_PUBLIC_SITE_URL must be an origin.');
  return url;
}
