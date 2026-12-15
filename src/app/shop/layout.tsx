import type { ReactNode } from 'react';
import { buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Shop Menswear Collection',
  description:
    "Browse B2B MENSWEAR's curated collection of formal shirts, T-shirts, tailored trousers, selvedge denim, jackets, and everyday essentials.",
  path: '/shop',
  keywords: [
    'buy menswear online India',
    'formal shirts Tenkasi',
    'luxury cotton t-shirts men',
    'menswear shop B2B MENSWEAR',
  ],
});

export default function ShopLayout({ children }: { children: ReactNode }) {
  return children;
}
