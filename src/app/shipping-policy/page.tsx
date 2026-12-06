'use client';

import React from 'react';
import { PolicyPageLayout } from '@/components/layout/PolicyPageLayout';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel } from '@/lib/geo';

export default function ShippingPolicyPage() {
  const { deliveryProviders, shippingSettings, primaryStore, formatPrice } = useStore();
  const enabledCouriers = deliveryProviders.filter((p) => p.isEnabled);

  return (
    <PolicyPageLayout
      badge="FULFILLMENT & LOGISTICS"
      title="Shipping and Delivery Policy"
      subtitle="Transparent details on supported Indian couriers, PIN-code checks, shipping fees, free shipping rules, in-store self collection, and manual shipment tracking."
    >
      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">1. Supported Courier Providers</h2>
        <p>Orders requiring delivery outside in-store self collection are dispatched via our supported courier partners:</p>
        <ul className="list-disc pl-5 space-y-1">
          {enabledCouriers.map((c) => (
            <li key={c.code}>
              <strong>{c.displayName}</strong> — Default charge: {formatPrice(c.defaultShippingCharge)} (subject to PIN-specific rates and free-shipping eligibility).
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">2. PIN Code Serviceability Verification</h2>
        <p>
          Delivery availability is checked per six-digit Indian PIN code against our maintained serviceability database. Each courier status is explicitly displayed as <strong>Verified Available</strong>, <strong>Not Serviceable</strong>, or <strong>Availability Not Verified</strong>. Unverified PIN codes are not assumed serviceable.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">3. Delivery Charges & Free Shipping Rules</h2>
        <p>
          {shippingSettings.freeShippingEnabled ? (
            <>
              Currently, <strong>{formatThresholdRuleLabel(shippingSettings.freeShippingThreshold, shippingSettings.thresholdOperator)}</strong>{' '}
              (based on products subtotal). Orders at or below the threshold pay the applicable courier charge configured for their selected carrier and PIN code.
            </>
          ) : (
            <>Standard courier shipping charges apply based on your selected carrier and PIN code.</>
          )}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">4. In-Store Self Collection (Within {primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm} KM)</h2>
        <p>
          {shippingSettings.pickupEnabled ? (
            <>
              Customers located within <strong>{primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm} KM</strong> (straight-line distance verified using optional browser Geolocation and the Haversine formula) may select <strong>In-Store Self Collection</strong> and visit our Tenkasi store directly to collect their order once ready (₹0 shipping fee). Customers may still opt for courier delivery at any time.
            </>
          ) : (
            <>In-Store Self Collection is currently paused by the store administration.</>
          )}
        </p>
        {primaryStore.address && (
          <p className="text-xs text-neutral-600">
            <strong>Store Address:</strong> {primaryStore.storeName}, {primaryStore.address}
            {primaryStore.openingHours ? ` • Hours: ${primaryStore.openingHours}` : ''}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">5. Manual Courier Booking & Package Tracking</h2>
        <p>
          All courier parcels are booked manually by our fulfillment team after order confirmation rather than through automated carrier dispatch. Once dispatched, your official consignment/tracking number and shipment status appear in your <strong>My Orders</strong> portal, complete with a copy button and a <strong>TRACK PACKAGE</strong> link to the courier&apos;s official tracking portal where supported.
        </p>
        <p>
          Estimated transit times are shown on checkout only where explicitly verified for your destination PIN code and courier.
        </p>
      </section>
    </PolicyPageLayout>
  );
}
