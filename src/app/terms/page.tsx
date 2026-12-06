'use client';

import React from 'react';
import { PolicyPageLayout } from '@/components/layout/PolicyPageLayout';
import { useStore } from '@/context/StoreContext';

export default function TermsPage() {
  const { siteSettings } = useStore();
  const brand = siteSettings.legalBusinessName || siteSettings.brandName || 'B2B MENSWEAR';

  return (
    <PolicyPageLayout
      badge="LEGAL TERMS"
      title="Terms & Conditions"
      subtitle={`Governing purchases, pricing verification, shipping terms, and user accounts at ${brand}.`}
    >
      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">1. Account & Orders</h2>
        <p>
          Customers must sign in with a valid account to place orders. All item prices, inventory quantities, courier eligibility, and shipping charges are verified authoritatively on the server at the time of order placement.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">2. Pricing & Availability</h2>
        <p>
          Product prices are listed in Indian Rupees (INR). Final payable amount equals Product Subtotal plus verified Shipping Charges. Inventory is allocated upon successful checkout validation.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">3. Delivery &amp; In-Store Self Collection</h2>
        <p>
          Courier shipments are fulfilled only to PIN codes verified as serviceable for the selected carrier (ST Courier, Professional Courier, or India Post). In-Store Self Collection (customers visit our store in person to collect their order) is available when enabled and when the customer&apos;s verified coordinates fall within the configured store radius.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">4. Payment Confirmation</h2>
        <p>
          For online gateway orders, fulfillment begins only after verified server confirmation of payment. Cash on Delivery or WhatsApp confirmation orders remain pending payment until settled upon courier delivery or in-store collection.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
