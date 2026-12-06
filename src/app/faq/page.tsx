'use client';

import React from 'react';
import Link from 'next/link';
import { PolicyPageLayout } from '@/components/layout/PolicyPageLayout';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel } from '@/lib/geo';

export default function FaqPage() {
  const { deliveryProviders, shippingSettings, primaryStore } = useStore();
  const activeNames = deliveryProviders.filter((p) => p.isEnabled).map((p) => p.displayName).join(', ');
  const radius = primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm || 5;

  const faqs = [
    {
      q: 'Which courier partners do you support?',
      a: `We support ${activeNames || 'ST Courier, Professional Courier, and India Post'}. Available couriers depend on your verified 6-digit Indian PIN code at checkout.`,
    },
    {
      q: 'How do I check if delivery is available to my PIN code?',
      a: 'Enter your 6-digit Indian PIN code on any product page or during checkout. The system shows whether each courier is Verified Available, Not Serviceable, or Availability Not Verified.',
    },
    {
      q: 'When do I get free courier shipping?',
      a: shippingSettings.freeShippingEnabled
        ? `${formatThresholdRuleLabel(shippingSettings.freeShippingThreshold, shippingSettings.thresholdOperator)}. Orders at or below the threshold pay the configured shipping rate.`
        : 'Standard courier shipping charges configured in our delivery schedule apply at checkout.',
    },
    {
      q: `How does In-Store Self Collection within ${radius} KM work?`,
      a: `During checkout, you may optionally grant browser location permission. If your straight-line Haversine distance from our store is ${radius} KM or less, In-Store Self Collection appears as an option so you can visit our Tenkasi store directly to collect your order. You can still choose courier delivery if you prefer.`,
    },
    {
      q: 'What happens if I deny browser location permission?',
      a: 'Location permission is optional. If denied or unavailable, you can proceed normally using your 6-digit PIN code and street address with our verified courier options.',
    },
    {
      q: 'How do I track my package after placing an order?',
      a: 'Our store team books courier parcels manually after confirmation. Once booked, your consignment/tracking number, shipment history, and TRACK PACKAGE link appear in your My Orders page.',
    },
  ];

  return (
    <PolicyPageLayout
      badge="HELP CENTER"
      title="Frequently Asked Questions"
      subtitle="Answers about PIN-code delivery checks, in-store self collection, shipping charges, and order tracking."
    >
      <div className="space-y-4">
        {faqs.map((item, idx) => (
          <div key={idx} className="p-5 bg-neutral-50 border border-neutral-200 space-y-1.5">
            <h2 className="text-sm font-black uppercase text-brand-black">{item.q}</h2>
            <p className="text-xs text-neutral-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-neutral-600">
        Still have questions? Visit our{' '}
        <Link href="/contact" className="text-brand-red font-bold hover:underline">
          Contact Us
        </Link>{' '}
        page for direct support.
      </p>
    </PolicyPageLayout>
  );
}
