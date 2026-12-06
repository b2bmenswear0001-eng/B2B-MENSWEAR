'use client';

import React from 'react';
import { PolicyPageLayout } from '@/components/layout/PolicyPageLayout';
import { useStore } from '@/context/StoreContext';

export default function PrivacyPolicyPage() {
  const { siteSettings } = useStore();
  const brand = siteSettings.brandName || 'B2B MENSWEAR';

  return (
    <PolicyPageLayout
      badge="LEGAL & DATA PROTECTION"
      title="Privacy Policy"
      subtitle={`How ${brand} collects, uses, and protects your account, address, and order information.`}
    >
      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">1. Information We Collect</h2>
        <p>
          When you create an account or place an order with {brand}, we collect your full name, email address, phone number, delivery address, and six-digit Indian PIN code solely to verify delivery availability, calculate shipping charges, and fulfill your purchase.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">2. Location Data Usage (Optional)</h2>
        <p>
          Browser Geolocation coordinates are requested strictly with your explicit permission when you click to check eligibility for In-Store Self Collection. Coordinates are used only to compute straight-line Haversine distance from our configured store coordinates and are never compulsory for checkout.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">3. Payments & Security</h2>
        <p>
          Online payments, when active, are processed through authorized payment gateway partners (such as Razorpay or Cashfree). {brand} never stores raw card numbers, CVV codes, or netbanking passwords in our database. Order authentication and data isolation are enforced via Supabase Auth and Row Level Security.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">4. Sharing with Delivery Partners</h2>
        <p>
          Your recipient name, delivery street address, phone number, and PIN code are shared with the courier service you select at checkout (ST Courier, Professional Courier, or India Post) solely to book and complete your shipment.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
