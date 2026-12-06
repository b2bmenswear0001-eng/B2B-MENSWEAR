import { NextRequest, NextResponse } from 'next/server';
import { paymentService } from '@/lib/server/payments/paymentService';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { isManualRefundState } from '@/lib/orderStatus';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server service role key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const rawBody = await req.text();
    const headers: Record<string, string> = {};
    req.headers.forEach((val, key) => {
      headers[key] = val;
    });

    const parsed = await paymentService.handleWebhook('cashfree', { rawBody, headers });
    if (!parsed.verified) {
      return NextResponse.json({ error: parsed.error || 'Invalid webhook signature.' }, { status: 401 });
    }

    let orderRow: {
      id: string;
      order_status: string;
      payment_status: string;
      total: number;
      refund_method?: string | null;
      refund_status?: string | null;
      refund_id?: string | null;
    } | null = null;
    if (parsed.gatewayOrderId) {
      const gwId = String(parsed.gatewayOrderId).trim();
      const byGw = await serviceClient
        .from('orders')
        .select('id, order_status, payment_status, total, refund_method, refund_status, refund_id')
        .eq('gateway_order_id', gwId)
        .maybeSingle();
      orderRow = byGw.data;
      if (!orderRow) {
        const byNum = await serviceClient
          .from('orders')
          .select('id, order_status, payment_status, total, refund_method, refund_status, refund_id')
          .eq('order_number', gwId)
          .maybeSingle();
        orderRow = byNum.data;
      }
    }

    if (!orderRow) {
      return NextResponse.json({ ok: true, ignored: true, reason: 'Order not matched.' });
    }

    const { error: txErr } = await serviceClient.from('payment_transactions').insert({
      order_id: orderRow.id,
      provider: 'cashfree',
      provider_order_id: parsed.gatewayOrderId || null,
      provider_payment_id: parsed.gatewayPaymentId || null,
      webhook_event_id: parsed.eventId || null,
      event_type: parsed.eventType || 'webhook',
      amount: parsed.amountInr ?? Number(orderRow.total) ?? 0,
      currency: 'INR',
      status: parsed.paymentStatus || 'pending',
      payload_summary: parsed.payloadSummary || {},
    });

    if (txErr && txErr.code === '23505') {
      return NextResponse.json({ ok: true, idempotentDuplicate: true });
    }

    if (parsed.refundStatus) {
      const nextRefundStatus = parsed.refundStatus.toUpperCase();
      const manualSettled = isManualRefundState({
        refundMethod: orderRow.refund_method,
        refundStatus: orderRow.refund_status,
        refundId: orderRow.refund_id,
      });

      // Never overwrite a completed Manual GPay/Cash/Bank payout unless Cashfree settled SUCCESS
      if (!manualSettled || nextRefundStatus === 'SUCCESS') {
        const isCancelledOrFailed = nextRefundStatus === 'CANCELLED' || nextRefundStatus === 'FAILED';
        const refundUpdates: Record<string, unknown> = {
          payment_status: isCancelledOrFailed ? 'paid' : 'refunded',
          refund_status: nextRefundStatus,
          refund_method: isCancelledOrFailed ? '' : 'cashfree',
        };
        if (parsed.refundId) refundUpdates.refund_id = parsed.refundId;
        if (parsed.amountInr != null) refundUpdates.refund_amount = parsed.amountInr;
        if (parsed.statusDescription) refundUpdates.refund_reason = parsed.statusDescription;
        if (nextRefundStatus === 'SUCCESS') refundUpdates.refunded_at = new Date().toISOString();

        await serviceClient
          .from('orders')
          .update(refundUpdates)
          .eq('id', orderRow.id);
      }
    } else if (parsed.paymentStatus === 'paid') {
      await serviceClient
        .from('orders')
        .update({
          payment_status: 'paid',
          payment_id: parsed.gatewayPaymentId || parsed.gatewayOrderId || null,
          payment_provider: 'cashfree',
          order_status: orderRow.order_status === 'Pending Payment' ? 'Confirmed' : orderRow.order_status,
        })
        .eq('id', orderRow.id)
        .in('payment_status', ['pending', 'failed']);
    } else if (parsed.paymentStatus === 'failed') {
      await serviceClient
        .from('orders')
        .update({ payment_status: 'failed' })
        .eq('id', orderRow.id)
        .eq('payment_status', 'pending');
    }

    return NextResponse.json({ ok: true, processed: true, orderId: orderRow.id });
  } catch (err) {
    console.error('Webhook /api/webhooks/cashfree error:', err);
    return NextResponse.json({ error: 'Webhook processing error.' }, { status: 500 });
  }
}
