'use client';

import React from 'react';
import { PolicyPageLayout } from '@/components/layout/PolicyPageLayout';
import { useStore } from '@/context/StoreContext';

export default function CancellationPolicyPage() {
  const { siteSettings } = useStore();

  return (
    <PolicyPageLayout
      badge="ORDER MODIFICATIONS"
      title="Cancellation Policy"
      subtitle="Terms governing order cancellation prior to manual courier booking or in-store self collection handover."
    >
      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">1. Pre-Dispatch Cancellations</h2>
        <p>
          Orders may be requested for cancellation before our fulfillment team books the parcel with the courier provider or marks an In-Store Self Collection order as picked up.
          {siteSettings.cancellationWindowHours != null
            ? ` Currently configured cancellation request window: within ${siteSettings.cancellationWindowHours} hours of order placement (prior to dispatch).`
            : ' Contact our store support team promptly with your Order Number before shipment booking.'}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">2. Orders Already Dispatched</h2>
        <p>
          Once an order status moves to <strong>Shipped</strong> and a manual courier consignment has been booked, cancellation in transit may not be possible. Please refer to our Returns and Refunds Policy once delivered.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-black uppercase text-brand-black">3. Cancelled Prepaid Orders</h2>
        <p>
          {siteSettings.refundProcessingDays
            ? `Approved cancellations for verified prepaid orders are refunded within ${siteSettings.refundProcessingDays} to the original payment source.`
            : 'Refund timelines for prepaid cancellations follow the payment gateway processing schedule configured in store business settings.'}
        </p>
      </section>
    </PolicyPageLayout>
  );
}
