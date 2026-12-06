import type { Metadata } from 'next';

export const SITE_NAME = 'B2B MENSWEAR';
export const DEFAULT_SITE_URL = 'https://b2bmenswear.site';
export const DEFAULT_TITLE = "B2B MENSWEAR | Modern Luxury Men's Fashion & Clothing";
export const DEFAULT_DESCRIPTION =
  "Shop B2B MENSWEAR for tailored men's shirts, T-shirts, formal wear, trousers, selvedge denim, and outerwear. Visit our store at 95/1, S Car St, Tenkasi or order online with all-India courier delivery and in-store self collection.";

export function getSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).trim();
  return raw.replace(/\/+$/, '');
}

export function buildPageMetadata(options: {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
}): Metadata {
  const url = `${getSiteUrl()}${options.path}`;
  return {
    title: options.title,
    description: options.description,
    alternates: options.noIndex ? undefined : { canonical: options.path },
    robots: options.noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true },
    openGraph: options.noIndex
      ? undefined
      : {
          title: `${options.title} | ${SITE_NAME}`,
          description: options.description,
          url,
          siteName: SITE_NAME,
          locale: 'en_IN',
          type: 'website',
        },
  };
}

export function getOrganizationJsonLd() {
  const siteUrl = getSiteUrl();
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'ClothingStore',
      name: SITE_NAME,
      url: siteUrl,
      logo: `${siteUrl}/logo.svg`,
      image: `${siteUrl}/logo.svg`,
      description: DEFAULT_DESCRIPTION,
      telephone: '+91-95859-87055',
      email: 'b2bmenswear0001@gmail.com',
      priceRange: '₹₹',
      currenciesAccepted: 'INR',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '95/1, S Car St',
        addressLocality: 'Tenkasi',
        addressRegion: 'Tamil Nadu',
        postalCode: '627811',
        addressCountry: 'IN',
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: 8.9560816931504,
        longitude: 77.3074558616238,
      },
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: [
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday',
            'Sunday',
          ],
          opens: '10:00',
          closes: '21:30',
        },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: siteUrl,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/shop?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}
