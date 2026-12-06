import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import { sendReturnDecisionEmail } from '@/lib/server/emailService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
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
    const action = String(body.action || '').trim();
    const adminNote = String(body.adminNote || '').trim().slice(0, 500);

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }
    if (!['approve', 'reject', 'mark_received'].includes(action)) {
      return NextResponse.json({ error: 'Unsupported return review action.' }, { status: 400 });
    }

    const { data: orderRow, error: fetchErr } = await client
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .maybeSingle();

    if (fetchErr || !orderRow) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (action === 'approve') {
      const updates = {
        order_status: 'Returned',
        return_status: 'Approved',
        return_admin_note:
          adminNote ||
          'Return approved. Send the product via courier and enter your return courier tracking ID, or return it directly to our store.',
        return_approved_at: new Date().toISOString(),
      };
      const { data: updatedRow, error: updErr } = await client
        .from('orders')
        .update(updates)
        .eq('id', orderId)
        .select('*, shipments(*, shipment_events(*))')
        .single();

      if (updErr || !updatedRow) {
        return NextResponse.json({ error: updErr?.message || 'Failed to approve return.' }, { status: 500 });
      }
      const updatedOrder = orderFromRow(updatedRow);
      await sendReturnDecisionEmail(updatedOrder, 'approved', updates.return_admin_note).catch(() => {});
      return NextResponse.json({
        ok: true,
        order: updatedOrder,
        message: 'Return approved — customer notified to return product via store drop-off or courier.',
      });
    }

    if (action === 'reject') {
      if (adminNote.length < 4) {
        return NextResponse.json(
          { error: 'Please provide a brief reason before rejecting the return.' },
          { status: 400 }
        );
      }
      const { data: updatedRow, error: updErr } = await client
        .from('orders')
        .update({
          order_status: 'Delivered',
          return_status: 'Rejected',
          return_admin_note: adminNote,
        })
        .eq('id', orderId)
        .select('*, shipments(*, shipment_events(*))')
        .single();

      if (updErr || !updatedRow) {
        return NextResponse.json({ error: updErr?.message || 'Failed to reject return.' }, { status: 500 });
      }
      const updatedOrder = orderFromRow(updatedRow);
      await sendReturnDecisionEmail(updatedOrder, 'rejected', adminNote).catch(() => {});
      return NextResponse.json({
        ok: true,
        order: updatedOrder,
        message: 'Return rejected and order reverted to Delivered.',
      });
    }

    // mark_received
    const noteToSave =
      adminNote ||
      orderRow.return_admin_note ||
      'Returned product physically received and inspected at store.';
    const { data: updatedRow, error: updErr } = await client
      .from('orders')
      .update({
        order_status: 'Returned',
        return_status: 'Received',
        return_admin_note: noteToSave,
        return_received_at: new Date().toISOString(),
      })
      .eq('id', orderId)
      .select('*, shipments(*, shipment_events(*))')
      .single();

    if (updErr || !updatedRow) {
      return NextResponse.json(
        { error: updErr?.message || 'Failed to mark return as received.' },
        { status: 500 }
      );
    }

    const updatedOrder = orderFromRow(updatedRow);
    await sendReturnDecisionEmail(updatedOrder, 'received', noteToSave).catch(() => {});
    return NextResponse.json({
      ok: true,
      order: updatedOrder,
      message: 'Returned product marked Received at Store. Ready to issue Cashfree or manual GPay/Cash refund.',
    });
  } catch (err) {
    console.error('[api/admin/returns POST]', err);
    return NextResponse.json({ error: 'Invalid return action request.' }, { status: 400 });
  }
}
