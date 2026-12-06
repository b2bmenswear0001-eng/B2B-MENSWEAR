import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { paymentService } from '@/lib/server/payments/paymentService';
import { GatewayProviderName } from '@/lib/server/payments/types';
import { sendOrderLifecycleEmails } from '@/lib/server/emailService';
import { orderFromRow } from '@/lib/supabaseMappers';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { enforceRateLimit } from '@/lib/server/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Authentication required.' }, { status: 401 });
  }

  const rateLimited = enforceRateLimit(req, 'pay_verify', 25, 10 * 60 * 1000, auth.user.id);
  if (rateLimited) return rateLimited;

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server service role key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const provider = String(body.provider || '').trim() as GatewayProviderName;
    const orderId = String(body.orderId || '').trim();

    if (!['razorpay', 'cashfree'].includes(provider)) {
      return NextResponse.json({ error: 'Unsupported payment provider.' }, { status: 400 });
    }
    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }

    const { data: order, error: orderErr } = await serviceClient
      .from('orders')
      .select('id, order_number, user_id, total, gateway_order_id, payment_status, order_status')
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (order.user_id !== auth.user.id) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    if (order.payment_status === 'paid') {
      return NextResponse.json({
        ok: true,
        verified: true,
        status: 'paid',
        message: 'Order payment already verified.',
      });
    }

    if (order.payment_status === 'refunded') {
      return NextResponse.json(
        { error: 'Cannot verify payment on an already refunded order.' },
        { status: 409 }
      );
    }

    if (order.order_status === 'Cancelled') {
      return NextResponse.json(
        { error: 'Cannot verify payment on a cancelled order.' },
        { status: 409 }
      );
    }

    // Bind strictly to server-assigned gateway_order_id to block cross-order payment swap attacks
    const expectedGatewayOrderId = String(order.gateway_order_id || '').trim();
    const submittedGatewayOrderId = body.gatewayOrderId ? String(body.gatewayOrderId).trim() : '';

    if (expectedGatewayOrderId && submittedGatewayOrderId && submittedGatewayOrderId !== expectedGatewayOrderId) {
      return NextResponse.json(
        { error: 'Gateway order reference mismatch for this order.' },
        { status: 400 }
      );
    }

    const authoritativeGatewayOrderId =
      expectedGatewayOrderId ||
      submittedGatewayOrderId ||
      order.order_number;

    const result = await paymentService.verifyPayment(provider, {
      orderId: order.id,
      gatewayOrderId: authoritativeGatewayOrderId,
      gatewayPaymentId: body.gatewayPaymentId ? String(body.gatewayPaymentId) : undefined,
      signature: body.signature ? String(body.signature) : undefined,
      expectedAmountInr: Number(order.total) || 0,
    });

    await serviceClient.from('payment_transactions').insert({
      order_id: order.id,
      provider,
      provider_order_id: result.gatewayOrderId || null,
      provider_payment_id: result.gatewayPaymentId || null,
      event_type: 'client_verify_attempt',
      amount: Number(order.total) || 0,
      currency: 'INR',
      status: result.verified ? 'paid' : result.status,
      payload_summary: { verified: result.verified, error: result.error || null },
    });

    if (!result.verified) {
      return NextResponse.json(result, { status: 400 });
    }

    const nextOrderStatus = order.order_status === 'Pending Payment' ? 'Confirmed' : order.order_status;
    const { data: paidOrderRow } = await serviceClient
      .from('orders')
      .update({
        payment_status: 'paid',
        payment_id: result.gatewayPaymentId || result.gatewayOrderId,
        payment_provider: provider,
        order_status: nextOrderStatus,
      })
      .eq('id', order.id)
      .in('payment_status', ['pending', 'failed'])
      .select('*, shipments(*, shipment_events(*))')
      .maybeSingle();

    if (paidOrderRow) {
      await sendOrderLifecycleEmails(orderFromRow(paidOrderRow), 'payment_confirmed').catch(() => {});
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error('POST /api/payments/verify error:', err);
    return NextResponse.json({ error: 'Failed to verify payment.' }, { status: 500 });
  }
}
