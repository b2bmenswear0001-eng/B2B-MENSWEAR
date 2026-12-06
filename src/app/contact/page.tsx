'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel } from '@/lib/geo';
import { StoreMap } from '@/components/maps/StoreMap';
import { 
  Phone, 
  Mail, 
  MessageSquare, 
  MapPin, 
  Clock, 
  Send, 
  CheckCircle2, 
  ChevronDown,
  ChevronUp,
  ExternalLink
} from 'lucide-react';

export default function ContactPage() {
  const { showToast, siteSettings, primaryStore, shippingSettings, deliveryProviders } = useStore();
  const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const whatsappRaw = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || siteSettings.supportPhone || '').replace(/\D/g, '');
  const displayPhone = siteSettings.supportPhone || primaryStore.contactPhone;
  const displayEmail = siteSettings.supportEmail || primaryStore.contactEmail;
  const fullStoreAddress = [
    primaryStore.address,
    primaryStore.city,
    primaryStore.state,
    primaryStore.pincode,
  ]
    .filter(Boolean)
    .join(', ');
  const displayAddress = siteSettings.registeredAddress || fullStoreAddress;

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Product Inquiries');
  const [message, setMessage] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!name.trim() || !email.trim() || !message.trim()) {
      showToast('Please fill out all required fields', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Failed to send inquiry', 'error');
        return;
      }
      setIsSubmitted(true);
      showToast('Your inquiry has been emailed to our team', 'success');
    } catch {
      showToast('Network error while sending inquiry', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const enabledCouriersText =
    deliveryProviders
      .filter((p) => p.isEnabled)
      .map((p) => p.displayName)
      .join(', ') || 'ST Courier, Professional Courier, and India Post';

  const faqs = [
    {
      q: 'Which courier partners do you ship through?',
      a: `We support ${enabledCouriersText}. Verified availability is checked per 6-digit Indian PIN code at checkout, and our team books shipments manually after order confirmation.`
    },
    {
      q: 'How does free courier shipping and in-store self collection work?',
      a: `${
        shippingSettings.freeShippingEnabled
          ? formatThresholdRuleLabel(shippingSettings.freeShippingThreshold, shippingSettings.thresholdOperator) + '. '
          : ''
      }Customers within ${primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm} KM using browser location access can also choose In-Store Self Collection to pick up their order directly at our Tenkasi store.`
    },
    {
      q: 'What is your return and exchange policy?',
      a: siteSettings.returnWindowDays != null
        ? `Eligible unworn garments with original tags may be returned within ${siteSettings.returnWindowDays} days of delivery. See our Returns Policy page for complete rules.`
        : 'Please review our Returns & Refunds Policy page or contact support for configurable return eligibility guidelines.'
    },
    {
      q: 'How can I track my order after dispatch?',
      a: 'Sign in and open My Orders in your Account portal. Once our team books your courier parcel manually, your tracking number and official TRACK PACKAGE option appear there.'
    },
    {
      q: 'Is Cash on Delivery (COD) supported?',
      a: 'Cash on Delivery and Pay at Store during self collection can be selected at checkout alongside configured online payment gateways.'
    }
  ];

  return (
    <div className="bg-white min-h-screen">
      {/* Header Banner */}
      <div className="bg-neutral-900 text-white py-16 px-4 sm:px-6 lg:px-8 border-b border-neutral-800">
        <div className="max-w-4xl mx-auto text-center">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-2">
            CLIENT CONCIERGE & SUPPORT
          </span>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white font-display">
            Contact B2B Mens Wear
          </h1>
          <p className="mt-3 text-sm text-neutral-300 font-light max-w-xl mx-auto">
            Our styling advisors and customer care team are available 6 days a week to ensure your sartorial journey is seamless.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {/* Contact Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-14">
          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <Phone className="w-6 h-6 text-brand-red mb-3" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-1">Direct Phone</h4>
            <p className="text-xs text-neutral-600 mb-2">
              {siteSettings.supportHours || primaryStore.openingHours || 'Mon – Sat, 9:30 AM – 9:00 PM'}
            </p>
            {displayPhone ? (
              <a href={`tel:${displayPhone.replace(/\s+/g, '')}`} className="text-xs font-bold text-brand-black hover:text-brand-red transition-colors">
                {displayPhone}
              </a>
            ) : (
              <span className="text-xs text-neutral-500">Contact number updating soon</span>
            )}
          </div>

          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <Mail className="w-6 h-6 text-brand-red mb-3" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-1">Support Email</h4>
            <p className="text-xs text-neutral-600 mb-2">Order &amp; fulfillment inquiries</p>
            {displayEmail ? (
              <a href={`mailto:${displayEmail}`} className="text-xs font-bold text-brand-black hover:text-brand-red transition-colors">
                {displayEmail}
              </a>
            ) : (
              <span className="text-xs text-neutral-500">Support email updating soon</span>
            )}
          </div>

          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <MessageSquare className="w-6 h-6 text-green-600 mb-3" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-1">WhatsApp Support</h4>
            <p className="text-xs text-neutral-600 mb-2">Direct sizing &amp; order assistance</p>
            {whatsappRaw ? (
              <a 
                href={`https://wa.me/${whatsappRaw}?text=${encodeURIComponent('Hello B2B MENSWEAR, I need assistance.')}`} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-xs font-bold text-green-600 hover:underline"
              >
                Chat on WhatsApp &rarr;
              </a>
            ) : (
              <span className="text-xs text-neutral-500">WhatsApp support updating soon</span>
            )}
          </div>

          <div className="p-6 bg-neutral-50 border border-neutral-200">
            <MapPin className="w-6 h-6 text-brand-red mb-3" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-1">Store Location</h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {displayAddress || '95/1, S Car St, Tenkasi, Tamil Nadu 627811'}
            </p>
          </div>
        </div>

        {/* 2-Column: Interactive Form & Map / Address Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Contact Form (7 cols) */}
          <div className="lg:col-span-7 bg-neutral-50 p-8 border border-neutral-200">
            <h3 className="text-lg font-black uppercase tracking-tight text-brand-black mb-1 border-l-3 border-brand-red pl-2">
              Send Concierge An Inquiry
            </h3>
            <p className="text-xs text-neutral-500 mb-6">
              Have questions regarding garment measurements, bespoke orders, or bulk corporate gifting? Fill out the form below.
            </p>

            {isSubmitted ? (
              <div className="p-6 bg-white border border-green-300 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto" />
                <h4 className="text-sm font-bold uppercase text-brand-black">Message Sent Successfully</h4>
                <p className="text-xs text-neutral-600">
                  Thank you for reaching out, {name}. Our head concierge stylist will review your request and contact you at {email}.
                </p>
                <button
                  onClick={() => setIsSubmitted(false)}
                  className="mt-4 btn-black py-2 px-4 text-xs font-bold uppercase"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Your Full Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Vikram Malhotra"
                      className="w-full border border-neutral-300 p-2.5 bg-white focus:outline-none focus:border-brand-black"
                    />
                  </div>
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vikram@example.com"
                      className="w-full border border-neutral-300 p-2.5 bg-white focus:outline-none focus:border-brand-black"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Mobile Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full border border-neutral-300 p-2.5 bg-white focus:outline-none focus:border-brand-black"
                    />
                  </div>
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Inquiry Topic</label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full border border-neutral-300 p-2.5 bg-white focus:outline-none focus:border-brand-black uppercase font-bold"
                    >
                      <option value="Product Inquiries">Product & Fabric Inquiries</option>
                      <option value="Order Tracking">Order Tracking & Delivery</option>
                      <option value="Exchange / Return">Exchange or Return Request</option>
                      <option value="Bespoke / Bulk">Bespoke Wedding / Corporate Bulk</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Message Details *</label>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Provide details about the garment sizing, order number, or custom request..."
                    className="w-full border border-neutral-300 p-2.5 bg-white focus:outline-none focus:border-brand-black"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full btn-red py-3.5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Sending Inquiry...' : 'Transmit Inquiry to Concierge'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Right Map & Hours (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Configurable Store Map & Location Card */}
            <div className="bg-neutral-100 border border-neutral-300 overflow-hidden">
              {primaryStore.latitude != null && primaryStore.longitude != null ? (
                GOOGLE_MAPS_API_KEY ? (
                  <div className="relative aspect-video w-full bg-neutral-900">
                    <iframe
                      title={`${primaryStore.storeName} Location`}
                      src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&q=${primaryStore.latitude},${primaryStore.longitude}`}
                      width="100%"
                      height="100%"
                      style={{ border: 0 }}
                      allowFullScreen={false}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full"
                    />
                  </div>
                ) : (
                  <StoreMap
                    latitude={primaryStore.latitude}
                    longitude={primaryStore.longitude}
                    pickupRadiusKm={primaryStore.isActive ? primaryStore.pickupRadiusKm : undefined}
                    storeName={primaryStore.storeName || siteSettings.legalBusinessName}
                    addressLabel={displayAddress}
                    heightClassName="h-64"
                  />
                )
              ) : (
                <div className="relative aspect-video w-full bg-neutral-900 flex flex-col items-center justify-center text-center p-6">
                  <div className="space-y-2 text-neutral-400">
                    <MapPin className="w-8 h-8 text-brand-red mx-auto" />
                    <p className="text-xs font-semibold text-white">Store Location Map</p>
                    <p className="text-[11px] text-neutral-400">
                      95/1, S Car St, Tenkasi, Tamil Nadu 627811 — Live interactive map loading or updating soon.
                    </p>
                  </div>
                </div>
              )}

              <div className="p-5 bg-white text-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
                    <div>
                      <h5 className="font-bold uppercase text-brand-black">
                        {primaryStore.storeName || siteSettings.legalBusinessName}
                      </h5>
                      <p className="text-neutral-600 mt-0.5">
                        {displayAddress || '95/1, S Car St, Tenkasi, Tamil Nadu 627811'}
                      </p>
                    </div>
                  </div>
                  {primaryStore.latitude != null && primaryStore.longitude != null && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${primaryStore.latitude},${primaryStore.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold uppercase text-brand-red hover:underline flex items-center gap-1 shrink-0"
                    >
                      Directions <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex items-start gap-2.5 pt-2 border-t border-neutral-100">
                  <Clock className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-bold uppercase text-brand-black">Store &amp; Pickup Hours</h5>
                    <p className="text-neutral-600 mt-0.5">
                      {primaryStore.openingHours || siteSettings.supportHours || 'Mon – Sat, 9:30 AM – 9:00 PM'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {whatsappRaw && (
              <div className="p-6 bg-brand-black text-white border border-neutral-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-green-500 block mb-1">
                    DIRECT ASSISTANCE
                  </span>
                  <h4 className="text-sm font-bold uppercase text-white">Need Quick Sizing Guidance?</h4>
                  <p className="text-xs text-neutral-400 mt-0.5">Connect with our team on WhatsApp.</p>
                </div>
                <a
                  href={`https://wa.me/${whatsappRaw}?text=${encodeURIComponent('Hello B2B MENSWEAR, I need help with my order.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-red py-2.5 px-4 text-xs uppercase font-bold shrink-0 ml-4"
                >
                  Chat &rarr;
                </a>
              </div>
            )}
          </div>
        </div>

        {/* FAQ Accordion Section */}
        <div className="mt-16 pt-12 border-t border-neutral-200">
          <div className="text-center max-w-xl mx-auto mb-10">
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              HELP & GUIDANCE
            </span>
            <h3 className="text-2xl font-black uppercase tracking-tight text-brand-black">
              Frequently Asked Questions
            </h3>
          </div>

          <div className="max-w-3xl mx-auto divide-y divide-neutral-200 border border-neutral-200 bg-white">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="p-4 sm:p-5">
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-bold uppercase tracking-wide text-brand-black hover:text-brand-red transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-brand-red" /> : <ChevronDown className="w-4 h-4 shrink-0 text-neutral-400" />}
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-xs text-neutral-600 leading-relaxed font-light animate-fade-in">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
