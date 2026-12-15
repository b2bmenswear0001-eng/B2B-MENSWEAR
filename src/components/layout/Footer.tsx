'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel } from '@/lib/geo';
import { 
  Mail, 
  Phone, 
  MapPin, 
  MessageSquare, 
  CreditCard, 
  ShieldCheck, 
  Truck, 
  RotateCcw,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';

export const Footer = () => {
  const { shippingSettings, siteSettings, primaryStore, showToast, isAdmin } = useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail || isSubscribing) return;
    setIsSubscribing(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not subscribe right now', 'error');
        return;
      }
      setSubscribed(true);
      setNewsletterEmail('');
      showToast('Subscribed! Use code B2BFIRST15 at checkout.', 'success');
    } catch {
      showToast('Could not connect to subscription service', 'error');
    } finally {
      setIsSubscribing(false);
    }
  };

  const whatsappRaw = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || siteSettings.supportPhone || '').replace(/\D/g, '');
  const displayPhone = siteSettings.supportPhone || primaryStore.contactPhone;
  const displayEmail = siteSettings.supportEmail || primaryStore.contactEmail;
  const displayAddress =
    siteSettings.registeredAddress ||
    [primaryStore.storeName, primaryStore.address, primaryStore.city, primaryStore.state, primaryStore.pincode]
      .filter(Boolean)
      .join(', ');

  return (
    <footer className="bg-[#0A0A0A] text-white pt-16 pb-10 border-t border-neutral-800">
      {/* Brand Value Pillars */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 border-b border-neutral-800">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="flex items-start space-x-4">
            <div className="p-3 bg-neutral-900 border border-neutral-800 text-brand-red shrink-0">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-white">Flexible Indian Delivery</h4>
              <p className="text-xs text-neutral-400 mt-1">
                {shippingSettings.freeShippingEnabled
                  ? formatThresholdRuleLabel(shippingSettings.freeShippingThreshold, shippingSettings.thresholdOperator)
                  : 'ST Courier, Professional Courier & India Post.'}{' '}
                In-store self collection within {shippingSettings.pickupRadiusKm} KM (collect at store).
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="p-3 bg-neutral-900 border border-neutral-800 text-brand-red shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-white">Verified Checkout</h4>
              <p className="text-xs text-neutral-400 mt-1">Server-validated stock, PIN-code checks & manual dispatch tracking.</p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="p-3 bg-neutral-900 border border-neutral-800 text-brand-red shrink-0">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-white">Clear Return Policy</h4>
              <p className="text-xs text-neutral-400 mt-1">
                {siteSettings.returnWindowDays != null
                  ? `${siteSettings.returnWindowDays}-day return eligibility with transparent inspection.`
                  : 'Transparent return & cancellation rules in our store policy pages.'}
              </p>
            </div>
          </div>

          <div className="flex items-start space-x-4">
            <div className="p-3 bg-neutral-900 border border-neutral-800 text-brand-red shrink-0">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold uppercase tracking-wider text-white">Secure Order Processing</h4>
              <p className="text-xs text-neutral-400 mt-1">Gateway-ready architecture (Razorpay / Cashfree) & Cash on Delivery.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links & Info */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
          {/* Brand Info */}
          <div className="lg:col-span-2">
            <Link href="/" className="inline-block mb-4 group" aria-label="B2B MENSWEAR Home">
              <BrandLogo
                variant="dark"
                className="h-9 sm:h-10 w-auto transition-transform duration-200 group-hover:scale-[1.02]"
              />
            </Link>
            <p className="text-neutral-400 text-xs leading-relaxed max-w-sm mb-6">
              B2B Mens Wear is India&apos;s premier destination for contemporary men&apos;s tailoring and luxury everyday essentials. Combining modern minimalism, architectural silhouettes, and unmatched fabric craft.
            </p>

            <div className="space-y-2 text-xs text-neutral-300">
              <p className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-brand-red shrink-0" />
                {displayPhone ? (
                  <a href={`tel:${displayPhone.replace(/\s+/g, '')}`} className="hover:text-white transition-colors">
                    {displayPhone}
                  </a>
                ) : (
                  <span className="text-neutral-500">Phone details updating soon</span>
                )}
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-red shrink-0" />
                {displayEmail ? (
                  <a href={`mailto:${displayEmail}`} className="hover:text-white transition-colors">
                    {displayEmail}
                  </a>
                ) : (
                  <span className="text-neutral-500">Support email updating soon</span>
                )}
              </p>
              {whatsappRaw && (
                <p className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-green-500 shrink-0" />
                  <a
                    href={`https://wa.me/${whatsappRaw}?text=${encodeURIComponent('Hello B2B MENSWEAR, I need assistance with my order.')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-green-400 text-green-500 font-semibold transition-colors"
                  >
                    WhatsApp Support &rarr;
                  </a>
                </p>
              )}
              <p className="flex items-start gap-2 pt-1 text-neutral-400">
                <MapPin className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
                <span>{displayAddress || '95/1, S Car St, Tenkasi, Tamil Nadu 627811'}</span>
              </p>
            </div>
          </div>

          {/* Clothing Categories */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white mb-4 border-l-2 border-brand-red pl-2">
              Collections
            </h4>
            <ul className="space-y-2.5 text-xs text-neutral-400">
              <li><Link href="/shop?category=t-shirts" className="hover:text-brand-red transition-colors">Supima T-Shirts</Link></li>
              <li><Link href="/shop?category=shirts" className="hover:text-brand-red transition-colors">Oxford & Linen Shirts</Link></li>
              <li><Link href="/shop?category=formal-wear" className="hover:text-brand-red transition-colors">Italian Blazers & Suits</Link></li>
              <li><Link href="/shop?category=jackets" className="hover:text-brand-red transition-colors">Leather & Bomber Jackets</Link></li>
              <li><Link href="/shop?category=jeans" className="hover:text-brand-red transition-colors">Selvedge Denim</Link></li>
              <li><Link href="/shop?category=traditional-wear" className="hover:text-brand-red transition-colors">Bandhgala & Kurtas</Link></li>
              <li><Link href="/shop?category=accessories" className="hover:text-brand-red transition-colors">Belts & Accessories</Link></li>
            </ul>
          </div>

          {/* Customer Care & Policies */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white mb-4 border-l-2 border-brand-red pl-2">
              Policies & Support
            </h4>
            <ul className="space-y-2 text-xs text-neutral-400">
              <li><Link href="/account?tab=orders" className="hover:text-brand-red transition-colors">Track Your Order</Link></li>
              <li><Link href="/shipping-policy" className="hover:text-brand-red transition-colors">Shipping & Delivery Policy</Link></li>
              <li><Link href="/returns-policy" className="hover:text-brand-red transition-colors">Returns & Refunds Policy</Link></li>
              <li><Link href="/cancellation-policy" className="hover:text-brand-red transition-colors">Cancellation Policy</Link></li>
              <li><Link href="/privacy-policy" className="hover:text-brand-red transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-brand-red transition-colors">Terms & Conditions</Link></li>
              <li><Link href="/faq" className="hover:text-brand-red transition-colors">Frequently Asked Questions</Link></li>
              <li><Link href="/contact" className="hover:text-brand-red transition-colors">Contact Us</Link></li>
              <li><Link href="/about" className="hover:text-brand-red transition-colors">About Us</Link></li>
              {isAdmin && (
                <li><Link href="/admin" className="text-brand-red hover:underline font-semibold">Admin Panel Portal</Link></li>
              )}
            </ul>
          </div>

          {/* Newsletter Box */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white mb-4 border-l-2 border-brand-red pl-2">
              Privilege Club
            </h4>
            <p className="text-xs text-neutral-400 leading-relaxed mb-4">
              Subscribe to unlock private seasonal drops, bespoke lookbooks, and early access to limited releases.
            </p>

            {subscribed ? (
              <div className="p-3 bg-neutral-900 border border-green-800 text-green-400 text-xs">
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  <CheckCircle2 className="w-4 h-4 text-green-400" /> You&apos;re on the list!
                </div>
                Thank you for subscribing to our private style club!
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 text-xs px-3 py-2.5 focus:outline-none focus:border-brand-red"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubscribing}
                  className="w-full bg-brand-red text-white text-xs font-bold uppercase tracking-wider py-2.5 hover:bg-brand-red-hover transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSubscribing ? 'Subscribing...' : 'Join Club'} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Copyright & Payment Methods */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 border-t border-neutral-900 flex flex-col md:flex-row items-center justify-between text-xs text-neutral-500 gap-4">
        <div className="text-center md:text-left">
          &copy; {new Date().getFullYear()} B2B MENS WEAR. All rights reserved. Crafted for the modern gentleman.{' '}
          <span className="text-neutral-600">•</span>{' '}
          Made by{' '}
          <a
            href="https://www.websmithlabs.site"
            target="_blank"
            rel="noopener noreferrer"
            className="text-neutral-300 font-semibold hover:text-white underline underline-offset-4 transition-colors"
          >
            WebSmithLabs
          </a>
        </div>
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-2 text-neutral-400">
          <span className="text-[10px] uppercase tracking-wider font-semibold">Payment Partners:</span>
          <span className="font-semibold text-neutral-300">Cashfree</span>
          <span>•</span>
          <span className="font-semibold text-neutral-300">UPI (GPay / PhonePe)</span>
          <span>•</span>
          <span className="font-semibold text-neutral-300">Visa / Mastercard</span>
          <span>•</span>
          <span className="font-semibold text-neutral-300">Cash on Delivery</span>
        </div>
      </div>
    </footer>
  );
};
