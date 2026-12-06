import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import { sendReturnDispatchEmail } from '@/lib/server/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Please sign in first.' }, { status: 401 });
  }

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials are missing on the server.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const deliveryMode = String(body.deliveryMode || '').trim();
    const courierName = String(body.courierName || '').trim().slice(0, 120);
    const trackingNumber = String(body.trackingNumber || '').trim().slice(0, 120);
    const courierNotes = String(body.courierNotes || '').trim().slice(0, 500);

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }
    if (!['self_dropoff', 'courier'].includes(deliveryMode)) {
      return NextResponse.json(
        { error: 'Select whether returning to store yourself or sending by courier.' },
        { status: 400 }
      );
    }

    if (deliveryMode === 'courier') {
      if (courierName.length < 2 || trackingNumber.length < 3) {
        return NextResponse.json(
          { error: 'Please enter the return courier company name and tracking ID / AWB.' },
          { status: 400 }
        );
      }
    }

    const { data: orderRow, error: fetchErr } = await client
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .eq('user_id', auth.user.id)
      .maybeSingle();

    if (fetchErr || !orderRow) {
      return NextResponse.json({ error: 'Order not found in your account.' }, { status: 404 });
    }

    if (!['Approved', 'In Transit', 'Dropoff Scheduled'].includes(orderRow.return_status || '')) {
      return NextResponse.json(
        {
          error:
            orderRow.return_status === 'Received'
              ? 'Store already marked this returned item as received.'
              : 'Admin must approve your return request before adding return dispatch details.',
        },
        { status: 400 }
      );
    }

    const nextReturnStatus = deliveryMode === 'courier' ? 'In Transit' : 'Dropoff Scheduled';
    const { data: updatedRow, error: updErr } = await client
      .from('orders')
      .update({
        return_status: nextReturnStatus,
        return_delivery_mode: deliveryMode,
        return_courier_name: deliveryMode === 'courier' ? courierName : 'Customer Self Store Drop-off',
        return_tracking_number: deliveryMode === 'courier' ? trackingNumber : '',
        return_courier_notes: courierNotes,
      })
      .eq('id', orderId)
      .eq('user_id', auth.user.id)
      .select('*, shipments(*, shipment_events(*))')
      .single();

    if (updErr || !updatedRow) {
      return NextResponse.json(
        { error: updErr?.message || 'Could not update return dispatch details.' },
        { status: 500 }
      );
    }

    const updatedOrder = orderFromRow(updatedRow);
    await sendReturnDispatchEmail(updatedOrder).catch(() => {});

    return NextResponse.json({
      ok: true,
      order: updatedOrder,
      message:
        deliveryMode === 'courier'
          ? 'Return courier tracking submitted to store!'
          : 'Self store drop-off scheduled! Bring your Order ID to the store.',
    });
  } catch (err) {
    console.error('[api/orders/return-dispatch POST]', err);
    return NextResponse.json({ error: 'Invalid return dispatch payload.' }, { status: 400 });
  }
}
