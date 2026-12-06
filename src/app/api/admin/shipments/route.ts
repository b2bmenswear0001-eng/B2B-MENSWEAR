import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { createServiceRoleClient, isSchemaMissingError } from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import { sendOrderLifecycleEmails } from '@/lib/server/emailService';
import { OrderStatus, ShipmentStatus } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_SHIPMENT_STATUSES: ShipmentStatus[] = [
  'Not Booked',
  'Booked',
  'Shipped',
  'In Transit',
  'Out for Delivery',
  'Delivered',
  'Delivery Failed',
  'Returned to Origin',
];

const ALLOWED_PROVIDERS = ['st_courier', 'professional_courier', 'india_post', 'local_pickup'];

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      {
        code: 'SERVICE_ROLE_MISSING',
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to manage shipments.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const action = String(body.action || 'save');
    const providerCode = String(body.providerCode || '').trim();
    const trackingNumber = String(body.trackingNumber || '').trim();
    const trackingUrl = String(body.trackingUrl || '').trim();
    const bookingDate = body.bookingDate ? String(body.bookingDate).trim() : null;
    const courierNotes = String(body.courierNotes || '').trim();
    const eventDescription = String(body.eventDescription || '').trim();

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }

    if (!ALLOWED_PROVIDERS.includes(providerCode)) {
      return NextResponse.json(
        { error: 'Please select a valid courier provider or in-store self collection.' },
        { status: 400 }
      );
    }

    if (trackingUrl && !trackingUrl.startsWith('https://')) {
      return NextResponse.json(
        { error: 'Tracking URL must start with https:// when provided.' },
        { status: 400 }
      );
    }

    let shipmentStatus = String(body.shipmentStatus || 'Booked') as ShipmentStatus;
    let nextOrderStatus: OrderStatus | null = body.orderStatus
      ? (String(body.orderStatus) as OrderStatus)
      : null;

    if (action === 'mark_as_shipped') {
      if (providerCode !== 'local_pickup' && !trackingNumber) {
        return NextResponse.json(
          { error: 'A valid tracking/consignment number is required to mark a courier order as shipped.' },
          { status: 400 }
        );
      }
      shipmentStatus = 'Shipped';
      nextOrderStatus = 'Shipped';
    } else if (!ALLOWED_SHIPMENT_STATUSES.includes(shipmentStatus)) {
      return NextResponse.json({ error: 'Invalid shipment status.' }, { status: 400 });
    } else if (!nextOrderStatus) {
      if (shipmentStatus === 'Delivered') nextOrderStatus = 'Delivered';
      else if (shipmentStatus === 'Returned to Origin') nextOrderStatus = 'Returned';
      else if (shipmentStatus === 'Shipped' || shipmentStatus === 'In Transit') nextOrderStatus = 'Shipped';
      else if (shipmentStatus === 'Out for Delivery') nextOrderStatus = 'Out for Delivery';
    }

    if (nextOrderStatus === 'Pending Payment') {
      const { data: existingOrder } = await serviceClient
        .from('orders')
        .select('payment_status')
        .eq('id', orderId)
        .maybeSingle();
      if (
        existingOrder &&
        (existingOrder.payment_status === 'paid' || existingOrder.payment_status === 'refunded')
      ) {
        return NextResponse.json(
          { error: 'Paid or refunded orders cannot be moved back to Pending Payment.' },
          { status: 400 }
        );
      }
    }

    const { error: rpcErr } = await serviceClient.rpc('update_order_shipment_atomic', {
      p_order_id: orderId,
      p_provider_code: providerCode,
      p_tracking_number: trackingNumber,
      p_tracking_url: trackingUrl,
      p_shipment_status: shipmentStatus,
      p_booking_date: bookingDate || new Date().toISOString().split('T')[0],
      p_courier_notes: courierNotes,
      p_event_description:
        eventDescription ||
        (action === 'mark_as_shipped'
          ? `Dispatched manually via ${providerCode.replace(/_/g, ' ')}. Tracking: ${trackingNumber || 'In-Store Self Collection'}`
          : `Shipment status updated to ${shipmentStatus}`),
      p_order_status: nextOrderStatus || '',
      p_admin_user_id: auth.user.id,
    });

    if (rpcErr) {
      if (isSchemaMissingError(rpcErr)) {
        return NextResponse.json(
          {
            code: 'MIGRATION_REQUIRED',
            error: 'Shipment tables/functions are not installed yet. Run supabase/migrations/ SQL files.',
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    const { data: updatedOrder, error: fetchErr } = await serviceClient
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .single();

    if (fetchErr || !updatedOrder) {
      return NextResponse.json({ error: 'Shipment saved but failed to reload order.' }, { status: 500 });
    }

    const orderObj = orderFromRow(updatedOrder);
    await sendOrderLifecycleEmails(
      orderObj,
      shipmentStatus === 'Shipped' ? 'shipped' : 'status_updated'
    ).catch(() => {});

    return NextResponse.json({ order: orderObj });
  } catch (err) {
    console.error('POST /api/admin/shipments error:', err);
    return NextResponse.json({ error: 'Failed to save shipment details.' }, { status: 500 });
  }
}
