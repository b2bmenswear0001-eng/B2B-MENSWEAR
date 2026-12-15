import type { MetadataRoute } from 'next';
import { createAnonOrUserClient } from '@/lib/server/supabaseAdmin';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '', changeFrequency: 'daily', priority: 1.0 },
  { path: '/shop', changeFrequency: 'daily', priority: 0.9 },
  { path: '/categories', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/faq', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/shipping-policy', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/returns-policy', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/cancellation-policy', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/privacy-policy', changeFrequency: 'yearly', priority: 0.4 },
  { path: '/terms', changeFrequency: 'yearly', priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${siteUrl}${route.path || '/'}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const client = createAnonOrUserClient();
  if (!client) {
    return entries;
  }

  try {
    const [productsRes, categoriesRes] = await Promise.all([
      client
        .from('products')
        .select('slug, images, created_at')
        .order('created_at', { ascending: false }),
      client.from('categories').select('slug, is_active, created_at'),
    ]);

    if (!categoriesRes.error && Array.isArray(categoriesRes.data)) {
      for (const cat of categoriesRes.data) {
        if (cat.is_active === false || !cat.slug) continue;
        entries.push({
          url: `${siteUrl}/shop?category=${encodeURIComponent(String(cat.slug))}`,
          lastModified: cat.created_at ? new Date(String(cat.created_at)) : now,
          changeFrequency: 'weekly',
          priority: 0.75,
        });
      }
    }

    if (!productsRes.error && Array.isArray(productsRes.data)) {
      for (const prod of productsRes.data) {
        if (!prod.slug) continue;
        const images = Array.isArray(prod.images)
          ? prod.images.map((u) => String(u).trim()).filter((u) => /^https?:\/\//i.test(u))
          : [];
        entries.push({
          url: `${siteUrl}/shop/${encodeURIComponent(String(prod.slug))}`,
          lastModified: prod.created_at ? new Date(String(prod.created_at)) : now,
          changeFrequency: 'weekly',
          priority: 0.85,
          ...(images.length > 0 ? { images: images.slice(0, 5) } : {}),
        });
      }
    }
  } catch (err) {
    console.error('Sitemap generation fallback triggered:', err);
  }

  return entries;
}
