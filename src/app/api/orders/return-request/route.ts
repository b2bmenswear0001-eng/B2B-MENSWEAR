import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { sendReturnRequestedEmail } from '@/lib/server/emailService';
import { loadShippingContext } from '@/lib/server/shippingService';
import { orderFromRow } from '@/lib/supabaseMappers';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Please sign in first.' }, { status: 401 });
  }

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials (SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY) are missing.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const cleanReason = String(body.reason || '').trim().slice(0, 500);
    const hasDamage = Boolean(body.hasDamage);
    const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
    const photos = rawPhotos
      .map((u: unknown) => String(u || '').trim())
      .filter((u: string) => /^https?:\/\//i.test(u))
      .slice(0, 6);

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }
    if (cleanReason.length < 5) {
      return NextResponse.json(
        { error: 'Please explain the reason for return (at least 5 characters).' },
        { status: 400 }
      );
    }
    if (hasDamage && photos.length === 0) {
      return NextResponse.json(
        { error: 'Please upload at least 1 clear photo of the damage/defect so admin can review.' },
        { status: 400 }
      );
    }

    const { data: orderRow, error: orderErr } = await client
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .eq('user_id', auth.user.id)
      .maybeSingle();

    if (orderErr || !orderRow) {
      return NextResponse.json({ error: 'Order not found in your account.' }, { status: 404 });
    }

    if (orderRow.order_status === 'Returned' && orderRow.return_status !== 'Rejected') {
      return NextResponse.json(
        { error: 'A return has already been requested for this order.' },
        { status: 409 }
      );
    }

    if (orderRow.order_status !== 'Delivered') {
      return NextResponse.json(
        {
          error:
            'Returns can only be requested once the order status is Delivered. Contact support if you need to cancel before dispatch.',
        },
        { status: 400 }
      );
    }

    const { siteSettings } = await loadShippingContext();
    if (siteSettings.returnWindowDays != null && siteSettings.returnWindowDays > 0) {
      const shipRow = Array.isArray(orderRow.shipments) ? orderRow.shipments[0] : orderRow.shipments;
      const deliveredTimestamp =
        shipRow?.delivered_at || orderRow.updated_at || orderRow.created_at;
      if (deliveredTimestamp) {
        const diffDays =
          (Date.now() - new Date(deliveredTimestamp).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > siteSettings.returnWindowDays) {
          return NextResponse.json(
            {
              error: `Return window of ${siteSettings.returnWindowDays} days since delivery has elapsed.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const { error: updateErr } = await client
      .from('orders')
      .update({
        order_status: 'Returned',
        return_status: 'Requested',
        return_reason: cleanReason,
        return_photos: photos,
        return_admin_note: '',
        return_delivery_mode: '',
        return_courier_name: '',
        return_tracking_number: '',
        return_courier_notes: '',
        return_requested_at: new Date().toISOString(),
        return_approved_at: null,
        return_received_at: null,
      })
      .eq('id', orderId)
      .eq('user_id', auth.user.id);

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message || 'Could not save return request.' },
        { status: 500 }
      );
    }

    const { data: updatedRow } = await client
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .single();

    const updatedOrder = orderFromRow(updatedRow || orderRow);
    await sendReturnRequestedEmail(updatedOrder, cleanReason, photos).catch(() => {});

    return NextResponse.json({
      ok: true,
      order: updatedOrder,
      message: 'Return request & photos submitted! Once approved by admin, you can drop off at store or enter return courier details.',
    });
  } catch (err) {
    console.error('[api/orders/return-request POST]', err);
    return NextResponse.json({ error: 'Invalid return request.' }, { status: 400 });
  }
}
