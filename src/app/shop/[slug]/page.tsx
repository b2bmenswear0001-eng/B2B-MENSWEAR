import type { Metadata } from 'next';
import ProductDetailClient from './ProductDetailClient';
import { getProductStaticParams } from '@/lib/staticParams';
import { createAnonOrUserClient } from '@/lib/server/supabaseAdmin';
import { SITE_NAME, buildBreadcrumbJsonLd, getSiteUrl } from '@/lib/seo';

export const dynamicParams = true;
export const revalidate = 300;

export function generateStaticParams() {
  return getProductStaticParams();
}

async function fetchProductSeoRow(slug: string) {
  if (!slug || slug === '__empty__') return null;
  const client = createAnonOrUserClient();
  if (!client) return null;

  const { data, error } = await client
    .from('products')
    .select('id, name, slug, description, fabric, category, price, images, stock, rating, review_count')
    .eq('slug', slug)
    .maybeSingle();

  if (error || !data) return null;

  const { data: reviewsData } = await client
    .from('reviews')
    .select('user_name, rating, title, comment, created_at')
    .eq('product_id', data.id)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(5);

  return {
    product: data,
    approvedReviews: Array.isArray(reviewsData) ? reviewsData : [],
  };
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const seoData = await fetchProductSeoRow(params.slug);
  const product = seoData?.product;
  if (!product) {
    return {
      title: 'Garment Details',
      robots: { index: false, follow: false },
    };
  }

  const images = Array.isArray(product.images) ? product.images.filter(Boolean) : [];
  const description =
    String(product.description || '').trim() ||
    `${product.name} in ${product.fabric || 'premium menswear fabric'} at B2B MENSWEAR. Shop online for ₹${Number(product.price).toLocaleString('en-IN')}.`;

  return {
    title: product.name,
    description: description.slice(0, 160),
    keywords: [
      product.name,
      product.category,
      product.fabric,
      'B2B MENSWEAR',
      'menswear India',
      'Tenkasi mens fashion',
    ].filter(Boolean),
    alternates: {
      canonical: `/shop/${product.slug}`,
    },
    openGraph: {
      title: `${product.name} | ${SITE_NAME}`,
      description: description.slice(0, 160),
      url: `${getSiteUrl()}/shop/${product.slug}`,
      siteName: SITE_NAME,
      locale: 'en_IN',
      type: 'website',
      images: images.map((url: string) => ({ url, alt: product.name })),
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} | ${SITE_NAME}`,
      description: description.slice(0, 160),
      images: images.slice(0, 1),
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const seoData = await fetchProductSeoRow(params.slug);
  const product = seoData?.product;
  const approvedReviews = seoData?.approvedReviews || [];
  const siteUrl = getSiteUrl();
  const images = product && Array.isArray(product.images) ? product.images.filter(Boolean) : [];
  const reviewCount = Number(product?.review_count ?? 0);
  const ratingValue = Number(product?.rating ?? 0);

  const productJsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: images,
        sku: product.id,
        category: product.category,
        material: product.fabric,
        brand: {
          '@type': 'Brand',
          name: SITE_NAME,
        },
        offers: {
          '@type': 'Offer',
          url: `${siteUrl}/shop/${product.slug}`,
          priceCurrency: 'INR',
          price: Number(product.price),
          availability:
            Number(product.stock ?? 0) > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: {
            '@type': 'Organization',
            name: SITE_NAME,
          },
          shippingDetails: {
            '@type': 'OfferShippingDetails',
            shippingDestination: {
              '@type': 'DefinedRegion',
              addressCountry: 'IN',
            },
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              handlingTime: {
                '@type': 'QuantitativeValue',
                minValue: 0,
                maxValue: 1,
                unitCode: 'DAY',
              },
              transitTime: {
                '@type': 'QuantitativeValue',
                minValue: 2,
                maxValue: 5,
                unitCode: 'DAY',
              },
            },
          },
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'IN',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: 3,
            returnMethod: 'https://schema.org/ReturnByMail',
          },
        },
        ...(reviewCount > 0 && ratingValue > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: Number(ratingValue.toFixed(1)),
                reviewCount,
              },
            }
          : {}),
        ...(approvedReviews.length > 0
          ? {
              review: approvedReviews.map((rev) => ({
                '@type': 'Review',
                author: {
                  '@type': 'Person',
                  name: rev.user_name || 'Verified Customer',
                },
                datePublished: rev.created_at
                  ? new Date(String(rev.created_at)).toISOString().split('T')[0]
                  : undefined,
                name: rev.title,
                reviewBody: rev.comment,
                reviewRating: {
                  '@type': 'Rating',
                  ratingValue: Number(rev.rating || 5),
                  bestRating: 5,
                  worstRating: 1,
                },
              })),
            }
          : {}),
      }
    : null;

  const breadcrumbJsonLd = product
    ? buildBreadcrumbJsonLd([
        { name: 'Home', path: '/' },
        { name: 'Shop', path: '/shop' },
        { name: product.name, path: `/shop/${product.slug}` },
      ])
    : null;

  return (
    <>
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      {breadcrumbJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />
      )}
      <ProductDetailClient />
    </>
  );
}
