import type { ReactNode } from 'react';
import { buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Shipping & Delivery Policy',
  description:
    'Courier delivery partners (ST Courier, Professional Courier, India Post), PIN code serviceability, free shipping rules, and in-store self collection details.',
  path: '/shipping-policy',
});

export default function ShippingPolicyLayout({ children }: { children: ReactNode }) {
  return children;
}
