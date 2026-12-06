'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { 
  ShieldCheck, 
  Sparkles, 
  Truck, 
  Award, 
  Users, 
  Leaf, 
  CheckCircle2, 
  ArrowRight 
} from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="bg-white min-h-screen">
      {/* Hero Header */}
      <div className="relative bg-neutral-900 text-white py-20 px-4 sm:px-6 lg:px-8 border-b border-neutral-800">
        <div className="max-w-4xl mx-auto text-center">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-2">
            HERITAGE & CRAFTSMANSHIP
          </span>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white font-display">
            The Story Behind B2B Mens Wear
          </h1>
          <p className="mt-4 text-sm sm:text-base text-neutral-300 font-light leading-relaxed max-w-2xl mx-auto">
            Crafting the definitive modern masculine wardrobe through architectural silhouettes, certified natural fabrics, and uncompromised precision tailoring.
          </p>
        </div>
      </div>

      {/* Brand Story Narrative */}
      <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-2">
              Our Genesis
            </span>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-brand-black font-display leading-tight">
              Bridging International Luxury and Fair Transparency
            </h2>
            <div className="mt-6 space-y-4 text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
              <p>
                Founded with a relentless obsession for cloth and cut, <strong>B2B MENS WEAR</strong> began with a single premise: why should a gentleman be forced to choose between exorbitant international luxury markups and flimsy fast-fashion disposable garments?
              </p>
              <p>
                We bypassed conventional retail distribution channels. By partnering directly with the world&apos;s most venerated textile mills—from Long-Staple Supima growers in the American Southwest and vintage denim weavers in Okayama, Japan, to fourth-generation merino wool spinners in Biella, Italy—we engineer luxury menswear with zero middleman inflated premiums.
              </p>
              <p>
                Every lapel, stitch, and lining is designed to endure. Our garments are not made for a season; they are tailored for a lifetime of distinction.
              </p>
            </div>

            <div className="mt-8 flex gap-4">
              <Link href="/shop" className="btn-red py-3 px-6 text-xs uppercase tracking-wider font-bold">
                Explore The Collection &rarr;
              </Link>
            </div>
          </div>

          <div className="relative aspect-[4/3] sm:aspect-square bg-neutral-100 border border-neutral-300 shadow-xl overflow-hidden">
            <Image
              src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1000&q=80"
              alt="Tailoring atelier"
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white text-xs">
              <span className="text-brand-red uppercase font-bold text-[10px] tracking-widest block mb-1">
                HANDCRAFTED IN OUR ATELIER
              </span>
              <p className="font-light text-neutral-200">
                Over 180 individual manual steps go into cutting, canvassing, and hand-finishing each B2B blazer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Mission & Vision Strip */}
      <section className="bg-neutral-900 text-white py-16 border-y border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="p-8 bg-neutral-800/60 border border-neutral-700">
              <span className="text-xs font-bold uppercase tracking-widest text-brand-red block mb-2">
                01 • OUR MISSION
              </span>
              <h3 className="text-xl sm:text-2xl font-black uppercase text-white mb-3">
                Empowering Confident Masculine Elegance
              </h3>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed font-light">
                To equip ambitious, modern men with impeccably tailored clothing that instills self-assurance in the boardroom, commanding presence at high-profile gatherings, and unmatched comfort during weekend leisure.
              </p>
            </div>

            <div className="p-8 bg-neutral-800/60 border border-neutral-700">
              <span className="text-xs font-bold uppercase tracking-widest text-brand-red block mb-2">
                02 • OUR VISION
              </span>
              <h3 className="text-xl sm:text-2xl font-black uppercase text-white mb-3">
                India&apos;s Foremost Luxury Menswear House
              </h3>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed font-light">
                To pioneer an international standard in direct-to-consumer bespoke menswear, maintaining ethical artisan employment, zero-waste garment patterns, and 100% sustainable organic packaging.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose B2B Mens Wear Pillars */}
      <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
            DISTINCTION IN EVERY DETAIL
          </span>
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
            Why Discerning Men Choose Us
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <div className="w-12 h-12 bg-white border border-neutral-300 text-brand-red flex items-center justify-center mb-4">
              <Award className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-brand-black mb-2">
              Super 130s Wool & Supima
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              We never compromise with cheap synthetic polyester blends. Our shirting uses long-staple Giza cotton and our tailoring is crafted with pure natural wool that breathes effortlessly.
            </p>
          </div>

          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <div className="w-12 h-12 bg-white border border-neutral-300 text-brand-red flex items-center justify-center mb-4">
              <Sparkles className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-brand-black mb-2">
              Floating Canvas Tailoring
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Unlike fused fast-fashion suits that bubble in humidity, B2B blazers feature floating horsehair canvas interiors that mold naturally to your body contour over time.
            </p>
          </div>

          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <div className="w-12 h-12 bg-white border border-neutral-300 text-brand-red flex items-center justify-center mb-4">
              <Leaf className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-brand-black mb-2">
              Sustainable & Fair Atelier
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Our craftsmen earn well above living wages with health benefits. All our garment boxes are crafted from 100% recycled biodegradable kraft paper with zero single-use plastics.
            </p>
          </div>
        </div>
      </section>

      {/* Brand Highlights Strip */}
      <section className="bg-brand-black text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <span className="text-3xl sm:text-4xl font-black text-brand-red font-display block">PIN-Verified</span>
              <span className="text-xs uppercase font-bold text-neutral-400 mt-1 block">Courier Coverage</span>
            </div>
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-display block">100%</span>
              <span className="text-xs uppercase font-bold text-neutral-400 mt-1 block">Quality Checked Fabrics</span>
            </div>
            <div>
              <span className="text-3xl sm:text-4xl font-black text-brand-red font-display block">3 Couriers</span>
              <span className="text-xs uppercase font-bold text-neutral-400 mt-1 block">ST, Professional & India Post</span>
            </div>
            <div>
              <span className="text-3xl sm:text-4xl font-black text-white font-display block">5 KM</span>
              <span className="text-xs uppercase font-bold text-neutral-400 mt-1 block">In-Store Self Collection</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
