import { NextRequest, NextResponse } from 'next/server';
import { paymentService } from '@/lib/server/payments/paymentService';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function processWebhook(req: NextRequest, provider: 'razorpay' | 'cashfree') {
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

    const parsed = await paymentService.handleWebhook(provider, { rawBody, headers });
    if (!parsed.verified) {
      return NextResponse.json({ error: parsed.error || 'Invalid webhook signature.' }, { status: 401 });
    }

    let orderRow: { id: string; order_status: string; total: number } | null = null;
    if (parsed.internalOrderId) {
      const { data } = await serviceClient
        .from('orders')
        .select('id, order_status, total')
        .eq('id', parsed.internalOrderId)
        .maybeSingle();
      orderRow = data;
    }
    if (!orderRow && parsed.gatewayOrderId) {
      const gwId = String(parsed.gatewayOrderId).trim();
      const byGw = await serviceClient
        .from('orders')
        .select('id, order_status, total')
        .eq('gateway_order_id', gwId)
        .maybeSingle();
      orderRow = byGw.data;
      if (!orderRow) {
        const byNum = await serviceClient
          .from('orders')
          .select('id, order_status, total')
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
      provider,
      provider_order_id: parsed.gatewayOrderId || null,
      provider_payment_id: parsed.gatewayPaymentId || null,
      webhook_event_id: parsed.eventId || null,
      event_type: parsed.eventType || 'webhook',
      amount: parsed.amountInr ?? Number(orderRow.total) ?? 0,
      currency: 'INR',
      status: parsed.paymentStatus || 'pending',
      payload_summary: parsed.payloadSummary || {},
    });

    // Unique index prevents duplicate processing of replayed webhooks
    if (txErr && txErr.code === '23505') {
      return NextResponse.json({ ok: true, idempotentDuplicate: true });
    }

    if (parsed.paymentStatus === 'paid') {
      await serviceClient
        .from('orders')
        .update({
          payment_status: 'paid',
          payment_id: parsed.gatewayPaymentId || parsed.gatewayOrderId || null,
          payment_provider: provider,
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
    } else if (parsed.paymentStatus === 'refunded') {
      await serviceClient
        .from('orders')
        .update({ payment_status: 'refunded' })
        .eq('id', orderRow.id);
    }

    return NextResponse.json({ ok: true, processed: true, orderId: orderRow.id });
  } catch (err) {
    console.error(`Webhook /api/webhooks/${provider} error:`, err);
    return NextResponse.json({ error: 'Webhook processing error.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return processWebhook(req, 'razorpay');
}
