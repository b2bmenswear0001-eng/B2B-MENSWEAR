'use client';

import React, { useState } from 'react';
import { apiRequest } from '@/lib/apiClient';
import { useStore } from '@/context/StoreContext';
import { DeliveryMethodCode, Order, ShipmentStatus } from '@/types';
import { X, Truck, CheckCircle2, Clock } from 'lucide-react';

interface Props {
  order: Order;
  onClose: () => void;
  onOrderUpdated: (updated: Order) => void;
}

const SHIPMENT_STATUSES: ShipmentStatus[] = [
  'Not Booked',
  'Booked',
  'Shipped',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Delivery Failed',
  'Returned to Origin',
];

export const AdminShipmentModal: React.FC<Props> = ({ order, onClose, onOrderUpdated }) => {
  const { showToast } = useStore();
  const s = order.shipment;

  const [providerCode, setProviderCode] = useState<DeliveryMethodCode>(
    (s?.providerCode || order.deliveryMethodCode || 'st_courier') as DeliveryMethodCode
  );
  const [trackingNumber, setTrackingNumber] = useState(
    s?.trackingNumber || order.trackingNumber || ''
  );
  const [trackingUrl, setTrackingUrl] = useState(s?.trackingUrl || '');
  const [bookingDate, setBookingDate] = useState(
    s?.bookingDate || new Date().toISOString().split('T')[0]
  );
  const [shipmentStatus, setShipmentStatus] = useState<ShipmentStatus>(
    s?.shipmentStatus || 'Not Booked'
  );
  const [courierNotes, setCourierNotes] = useState(s?.courierNotes || '');
  const [eventDescription, setEventDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submitShipment = async (action: 'save' | 'mark_as_shipped') => {
    if (action === 'mark_as_shipped' && providerCode !== 'local_pickup' && !trackingNumber.trim()) {
      showToast('Enter a courier tracking/consignment number before marking as shipped', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const res = await apiRequest<{ order: Order }>('/api/admin/shipments', {
        method: 'POST',
        body: JSON.stringify({
          action,
          orderId: order.id,
          providerCode,
          trackingNumber: trackingNumber.trim(),
          trackingUrl: trackingUrl.trim(),
          bookingDate,
          shipmentStatus,
          courierNotes: courierNotes.trim(),
          eventDescription: eventDescription.trim(),
        }),
      });

      if (!res.ok || !res.data.order) {
        showToast(res.data.error || 'Failed to update shipment', 'error');
        return;
      }

      onOrderUpdated(res.data.order);
      showToast(
        action === 'mark_as_shipped'
          ? `Order #${order.orderNumber} marked as Shipped!`
          : 'Shipment details saved',
        'success'
      );
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 animate-fade-in">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white w-full max-w-2xl p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10 max-h-[90vh] overflow-y-auto text-xs space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-brand-red block">
              MANUAL COURIER BOOKING & TRACKING
            </span>
            <h3 className="text-lg font-black uppercase text-brand-black">
              Shipment for Order #{order.orderNumber}
            </h3>
          </div>
          <button onClick={onClose} type="button">
            <X className="w-5 h-5 text-neutral-400 hover:text-brand-black" />
          </button>
        </div>

        {/* Snapshot summary */}
        <div className="p-3 bg-neutral-50 border border-neutral-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400 block">Customer Choice</span>
            <span className="font-bold text-brand-black">{order.deliveryMethodName || order.deliveryMethodCode}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400 block">Destination PIN</span>
            <span className="font-mono font-bold text-brand-black">
              {order.shippingPincode || order.shippingAddress?.pincode || '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400 block">Shipping Charged</span>
            <span className="font-bold text-brand-black">
              {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}
              {order.deliverySnapshot?.courierCostBorneByStore ? ' (Store absorbs courier fee)' : ''}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">Courier Provider *</label>
            <select
              value={providerCode}
              onChange={(e) => setProviderCode(e.target.value as DeliveryMethodCode)}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-bold"
            >
              <option value="st_courier">ST Courier</option>
              <option value="professional_courier">Professional Courier</option>
              <option value="india_post">India Post</option>
              <option value="local_pickup">In-Store Self Collection</option>
            </select>
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Booking Date</label>
            <input
              type="date"
              value={bookingDate}
              onChange={(e) => setBookingDate(e.target.value)}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">
              Tracking / Consignment Number {providerCode !== 'local_pickup' ? '*' : ''}
            </label>
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Enter official consignment number"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono font-bold"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Shipment Status *</label>
            <select
              value={shipmentStatus}
              onChange={(e) => setShipmentStatus(e.target.value as ShipmentStatus)}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-bold"
            >
              {SHIPMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">
            Custom Tracking URL <span className="font-normal text-neutral-400">(Optional HTTPS link)</span>
          </label>
          <input
            type="url"
            value={trackingUrl}
            onChange={(e) => setTrackingUrl(e.target.value)}
            placeholder="https://..."
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono text-[11px]"
          />
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">Courier Notes (Internal / Packaging)</label>
          <textarea
            rows={2}
            value={courierNotes}
            onChange={(e) => setCourierNotes(e.target.value)}
            placeholder="Receipt number, weight, actual courier fee paid..."
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
          />
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">Timeline Event Update Note (Shown to Customer)</label>
          <input
            type="text"
            value={eventDescription}
            onChange={(e) => setEventDescription(e.target.value)}
            placeholder="e.g. Dispatched from store via ST Courier"
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
          />
        </div>

        {/* History Preview */}
        {s?.events && s.events.length > 0 && (
          <div className="border-t border-neutral-200 pt-4">
            <h4 className="font-bold uppercase text-neutral-500 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Shipment History ({s.events.length})
            </h4>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {s.events.map((ev) => (
                <div key={ev.id} className="p-2 bg-neutral-50 border border-neutral-200 flex justify-between gap-2">
                  <div>
                    <strong className="text-brand-black uppercase">{ev.status}</strong> —{' '}
                    <span className="text-neutral-600">{ev.description}</span>
                  </div>
                  <span className="text-[10px] text-neutral-400 shrink-0">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-neutral-200 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-outline py-2.5 px-4 font-bold uppercase"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => submitShipment('save')}
            className="btn-black py-2.5 px-5 font-bold uppercase flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            Save Shipment Info
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => submitShipment('mark_as_shipped')}
            className="flex-1 btn-red py-2.5 px-5 font-bold uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Truck className="w-4 h-4" />
            MARK AS SHIPPED
          </button>
        </div>
      </div>
    </div>
  );
};
