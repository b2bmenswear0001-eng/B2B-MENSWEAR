'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/product/ProductCard';
import { formatThresholdRuleLabel } from '@/lib/geo';
import { Banner } from '@/types';
import { DEFAULT_HERO_IMAGE_URL, sanitizeCtaLink } from '@/lib/theme';
import { 
  ArrowRight, 
  Sparkles, 
  Truck, 
  ShieldCheck, 
  RotateCcw, 
  Clock, 
  Star, 
  CheckCircle2, 
  SlidersHorizontal 
} from 'lucide-react';

function renderHighlightedHeadline(title: string, highlightWord?: string) {
  const cleanWord = (highlightWord || '').trim();
  if (!cleanWord) return title;
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = title.split(regex);
  if (parts.length <= 1) return title;
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === cleanWord.toLowerCase() ? (
          <span key={i} className="text-brand-red">
            {part}
          </span>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export default function HomePage() {
  const { products, categories, banners, reviews, shippingSettings, siteSettings } = useStore();
  const [currentBannerIndex, setCurrentBannerIndex] = useState(0);

  const primaryHeroBanner: Banner = {
    id: 'default-hero',
    title: siteSettings.heroTitle || 'STYLE THAT DEFINES YOU.',
    subtitle:
      siteSettings.heroSubtitle ||
      'Discover precision-tailored menswear crafted from Supima cotton, Italian wool and Japanese denim.',
    badge: siteSettings.heroBadge,
    ctaText: siteSettings.heroPrimaryCtaText || 'Shop Now',
    ctaLink: sanitizeCtaLink(siteSettings.heroPrimaryCtaLink, '/shop'),
    image: sanitizeCtaLink(siteSettings.heroImageUrl, DEFAULT_HERO_IMAGE_URL),
    isActive: true,
  };

  // Only active banners rotate; fall back to the live Supabase-synced primary hero when none exist
  const displayBanners =
    banners.length > 0 ? banners.filter((b) => b.isActive) : [];
  const heroSlides =
    displayBanners.length > 0 ? displayBanners : [primaryHeroBanner];

  // Auto rotate banners every 7 seconds
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentBannerIndex((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const activeBanner = heroSlides[currentBannerIndex] || heroSlides[0];

  const newArrivals = products.filter((p) => p.isNew).slice(0, 4);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 4);
  const activeCategories = categories.filter((c) => c.isActive !== false);
  const featuredCategories = activeCategories.filter((c) => c.featured).slice(0, 6);

  return (
    <div className="bg-white">
      {/* 1. HERO BANNER SECTION */}
      <section className="relative w-full h-[68svh] min-h-[420px] max-h-[700px] sm:h-[82vh] sm:min-h-[580px] sm:max-h-[850px] bg-neutral-900 overflow-hidden">
        {heroSlides.map((banner, idx) => (
          <div
            key={banner.id}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              idx === currentBannerIndex ? 'opacity-100 z-10' : 'opacity-0 z-0'
            }`}
          >
            <Image
              src={banner.image}
              alt={banner.title}
              fill
              priority={idx === 0}
              className="object-cover object-top filter brightness-[0.78]"
            />
            {/* Gradient Overlays */}
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/40 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

            {/* Hero Content */}
            <div className="relative z-20 h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-center items-start text-white">
              {banner.badge && (
                <div className="inline-flex items-center gap-2 bg-brand-red text-[var(--brand-on-accent,#ffffff)] text-[10px] sm:text-xs font-bold uppercase tracking-[0.25em] px-3.5 py-1 mb-4 shadow-sm animate-fade-in">
                  <Sparkles className="w-3.5 h-3.5" />
                  {banner.badge}
                </div>
              )}

              {idx === 0 ? (
                <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight text-white max-w-2xl font-display leading-[1.05] drop-shadow-md">
                  {renderHighlightedHeadline(banner.title, siteSettings.heroHighlightWord)}
                </h1>
              ) : (
                <h2 className="text-4xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight text-white max-w-2xl font-display leading-[1.05] drop-shadow-md">
                  {renderHighlightedHeadline(banner.title, siteSettings.heroHighlightWord)}
                </h2>
              )}

              <p className="mt-4 sm:mt-5 text-sm sm:text-base lg:text-lg text-neutral-200 max-w-xl font-light leading-relaxed drop-shadow">
                {banner.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link
                  href={sanitizeCtaLink(banner.ctaLink, '/shop')}
                  className="btn-red py-3.5 px-8 text-xs sm:text-sm tracking-widest font-bold shadow-lg"
                >
                  {banner.ctaText || 'Shop Now'} &rarr;
                </Link>
                {siteSettings.heroSecondaryCtaText && (
                  <Link
                    href={sanitizeCtaLink(siteSettings.heroSecondaryCtaLink, '/categories')}
                    className="bg-white/10 hover:bg-white text-white hover:text-brand-black backdrop-blur-sm border border-white/30 py-3.5 px-8 text-xs sm:text-sm tracking-widest font-bold uppercase transition-all duration-200"
                  >
                    {siteSettings.heroSecondaryCtaText}
                  </Link>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* Carousel Slide Indicators */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex gap-2">
          {heroSlides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentBannerIndex(idx)}
              className={`h-1.5 transition-all duration-300 ${
                idx === currentBannerIndex ? 'w-8 bg-brand-red' : 'w-2 bg-white/40 hover:bg-white'
              }`}
              aria-label={`Slide ${idx + 1}`}
            />
          ))}
        </div>
      </section>

      {/* 2. VALUE PROPOSITIONS STRIP */}
      <section className="bg-neutral-50 border-y border-neutral-200 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center md:text-left">
            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="p-2.5 bg-white border border-neutral-200 text-brand-red shadow-sm">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">Verified Courier Delivery</h4>
                <p className="text-[11px] text-neutral-500">
                  {shippingSettings.freeShippingEnabled
                    ? formatThresholdRuleLabel(
                        shippingSettings.freeShippingThreshold,
                        shippingSettings.thresholdOperator
                      )
                    : 'PIN-verified Indian courier options'}
                </p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="p-2.5 bg-white border border-neutral-200 text-brand-red shadow-sm">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">Supima & Italian Wool</h4>
                <p className="text-[11px] text-neutral-500">Curated menswear fabrics &amp; tailoring</p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="p-2.5 bg-white border border-neutral-200 text-brand-red shadow-sm">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">Clear Returns</h4>
                <p className="text-[11px] text-neutral-500">
                  {siteSettings.returnWindowDays != null
                    ? `${siteSettings.returnWindowDays}-day return eligibility`
                    : 'Transparent store return policy'}
                </p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="p-2.5 bg-white border border-neutral-200 text-brand-red shadow-sm">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">In-Store Self Collection</h4>
                <p className="text-[11px] text-neutral-500">Customer self-collection at store within {shippingSettings.pickupRadiusKm} KM</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FEATURED CATEGORIES SECTION */}
      {featuredCategories.length > 0 && (
        <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 pb-4 border-b border-neutral-200">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
                Curated Wardrobe
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
                Featured Categories
              </h2>
            </div>
            <Link
              href="/categories"
              className="mt-3 sm:mt-0 text-xs font-bold uppercase tracking-wider text-neutral-900 hover:text-brand-red flex items-center gap-1 group"
            >
              <span>View All {activeCategories.length} Categories</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {featuredCategories.map((cat) => {
              const count = products.filter((p) => p.category === cat.slug).length;
              return (
                <Link
                  key={cat.id}
                  href={`/shop?category=${cat.slug}`}
                  className="group relative aspect-[3/4] bg-neutral-100 overflow-hidden border border-neutral-200"
                >
                  <Image
                    src={cat.image}
                    alt={cat.name}
                    fill
                    className="object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3 text-white">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-neutral-300 block">
                      {count} {count === 1 ? 'Item' : 'Items'}
                    </span>
                    <h3 className="text-sm font-bold uppercase tracking-tight text-white group-hover:text-brand-red transition-colors">
                      {cat.name}
                    </h3>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. NEW ARRIVALS SECTION */}
      <section className="py-14 bg-neutral-50 border-t border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 pb-4 border-b border-neutral-200">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
                Fresh Drops
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
                New Arrivals
              </h2>
            </div>
            <Link
              href="/shop?filter=new"
              className="mt-3 sm:mt-0 text-xs font-bold uppercase tracking-wider text-neutral-900 hover:text-brand-red flex items-center gap-1 group"
            >
              <span>Explore New Releases</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. BEST SELLERS SECTION */}
      <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 pb-4 border-b border-neutral-200">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
              Gentleman&apos;s Favorites
            </span>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
              Best Sellers
            </h2>
          </div>
          <Link
            href="/shop?filter=bestseller"
            className="mt-3 sm:mt-0 text-xs font-bold uppercase tracking-wider text-neutral-900 hover:text-brand-red flex items-center gap-1 group"
          >
            <span>View All Best Sellers</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {bestSellers.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 7. BRAND CRAFTSMANSHIP & HERITAGE HIGHLIGHT */}
      <section className="py-16 bg-neutral-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="relative aspect-[4/3] bg-neutral-800 overflow-hidden border border-neutral-700 shadow-xl">
              <Image
                src="https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=900&q=80"
                alt="Craftsmanship"
                fill
                className="object-cover"
              />
              <div className="absolute inset-0 bg-black/30" />
              <div className="absolute bottom-6 left-6 right-6 p-4 bg-black/80 backdrop-blur-sm border border-neutral-700">
                <span className="text-[10px] font-bold uppercase tracking-widest text-brand-red block mb-0.5">
                  {siteSettings.editorialAtelierBadge || 'Direct From Atelier'}
                </span>
                <p className="text-xs text-neutral-300">
                  {siteSettings.editorialAtelierText ||
                    'Eliminating traditional middleman markups so you experience bespoke-grade tailoring at fair prices.'}
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-2">
                  {siteSettings.editorialEyebrow || 'The B2B Difference'}
                </span>
                <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white font-display">
                  {siteSettings.editorialTitle || 'Precision Engineering In Every Stitch'}
                </h2>
              </div>

              <p className="text-neutral-300 text-sm leading-relaxed font-light">
                {siteSettings.editorialSubtitle ||
                  'At B2B Mens Wear, we do not follow fleeting fads. We design enduring menswear silhouettes cut with architectural precision. Every button is hand-anchored, every seam is micro-finished, and every textile is tested for lifelong durability.'}
              </p>

              <div className="grid grid-cols-2 gap-6 pt-2">
                <div className="border-l-2 border-brand-red pl-4">
                  <h4 className="text-2xl font-black text-white">100%</h4>
                  <p className="text-xs text-neutral-400 uppercase tracking-wider font-semibold mt-0.5">
                    Supima Cotton & Virgin Wool
                  </p>
                </div>
                <div className="border-l-2 border-brand-red pl-4">
                  <h4 className="text-2xl font-black text-white">{shippingSettings.pickupRadiusKm} KM</h4>
                  <p className="text-xs text-neutral-400 uppercase tracking-wider font-semibold mt-0.5">
                    In-Store Self Collection &amp; PIN-Verified Delivery
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <Link href="/about" className="btn-outline text-white border-white hover:bg-white hover:text-black">
                  Read Our Heritage &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

        {/* 8. CUSTOMER TESTIMONIALS (Approved real reviews only) */}
      {(() => {
        const approvedTestimonials = reviews
          .filter((r) => r.status === 'approved')
          .slice(0, 3);
        return (
          <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
                Verified Experiences
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
                What Gentlemen Say
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 mt-2">
                Authentic feedback from customers, verified and approved before publishing.
              </p>
            </div>

            {approvedTestimonials.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {approvedTestimonials.map((rev) => {
                  const reviewedProduct = products.find((p) => p.id === rev.productId);
                  return (
                    <div key={rev.id} className="p-6 bg-neutral-50 border border-neutral-200 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1 text-amber-500 mb-3">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`w-4 h-4 ${i < rev.rating ? 'fill-amber-500' : 'text-neutral-300'}`}
                            />
                          ))}
                        </div>
                        <h4 className="text-sm font-bold text-brand-black uppercase tracking-tight mb-2">
                          &ldquo;{rev.title}&rdquo;
                        </h4>
                        <p className="text-xs text-neutral-600 leading-relaxed">
                          {rev.comment}
                        </p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-neutral-200 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-brand-black block truncate">{rev.userName}</span>
                          {reviewedProduct ? (
                            <Link
                              href={`/shop/${reviewedProduct.slug}#reviews`}
                              className="text-[10px] text-brand-red hover:underline uppercase font-semibold block truncate"
                            >
                              {reviewedProduct.name}
                            </Link>
                          ) : (
                            <span className="text-[10px] text-neutral-400 uppercase">
                              {rev.verifiedPurchase ? 'Verified Buyer' : 'Customer Review'}
                            </span>
                          )}
                        </div>
                        {rev.verifiedPurchase && <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 sm:p-10 bg-neutral-50 border border-neutral-200 text-center max-w-2xl mx-auto">
                <p className="text-xs sm:text-sm text-neutral-600">
                  No approved customer testimonials have been published yet. Verified reviews from our customers appear here after moderation.
                </p>
                <Link
                  href="/shop"
                  className="btn-outline mt-5 inline-flex items-center gap-1.5 text-xs py-2.5 px-6 font-bold uppercase"
                >
                  Explore Our Collection &rarr;
                </Link>
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
