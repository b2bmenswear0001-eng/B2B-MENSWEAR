import type { ReactNode } from 'react';
import { buildBreadcrumbJsonLd, buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Frequently Asked Questions',
  description:
    'Answers on sizing, fabric care, Indian courier PIN code delivery, in-store self collection in Tenkasi, payments, and returns at B2B MENSWEAR.',
  path: '/faq',
  keywords: [
    'B2B MENSWEAR FAQ',
    'menswear Tenkasi delivery',
    'return policy B2B MENSWEAR',
    'cashfree payment menswear',
  ],
});

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Which courier partners do you support?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'We support ST Courier, Professional Courier, and India Post. Available couriers depend on your verified 6-digit Indian PIN code at checkout.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I check if delivery is available to my PIN code?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Enter your 6-digit Indian PIN code on any product page or during checkout to see Verified Available courier options.',
      },
    },
    {
      '@type': 'Question',
      name: 'How does In-Store Self Collection within 5 KM work?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'During checkout, you may optionally grant browser location permission. If you are within 5 KM of our Tenkasi store, In-Store Self Collection is available so you can collect your order directly from the store.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I track my package after placing an order?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Once our store team books your courier parcel manually, your consignment tracking number and live shipment history appear in My Orders.',
      },
    },
  ],
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: 'Home', path: '/' },
  { name: 'Frequently Asked Questions', path: '/faq' },
]);

export default function FaqLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
