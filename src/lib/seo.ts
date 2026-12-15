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
  keywords?: string[];
}): Metadata {
  const url = `${getSiteUrl()}${options.path}`;
  return {
    title: options.title,
    description: options.description,
    ...(options.keywords ? { keywords: options.keywords } : {}),
    alternates: options.noIndex ? undefined : { canonical: options.path },
    robots: options.noIndex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        },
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

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path}`,
    })),
  };
}

export function getOrganizationJsonLd() {
  const siteUrl = getSiteUrl();
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'ClothingStore',
      '@id': `${siteUrl}/#store`,
      name: SITE_NAME,
      url: siteUrl,
      logo: `${siteUrl}/logo.svg`,
      image: `${siteUrl}/logo.svg`,
      description: DEFAULT_DESCRIPTION,
      telephone: '+91-95859-87055',
      email: 'b2bmenswear0001@gmail.com',
      priceRange: '₹500 - ₹10,000',
      currenciesAccepted: 'INR',
      paymentAccepted: 'UPI, Cashfree Online, Credit Card, Debit Card, Cash on Delivery',
      areaServed: {
        '@type': 'Country',
        name: 'India',
      },
      hasMap: 'https://maps.google.com/?q=8.9560816931504,77.3074558616238',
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
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+91-95859-87055',
        contactType: 'customer service',
        areaServed: 'IN',
        availableLanguage: ['English', 'Tamil'],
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
      '@id': `${siteUrl}/#website`,
      name: SITE_NAME,
      url: siteUrl,
      publisher: { '@id': `${siteUrl}/#store` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/shop?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}
