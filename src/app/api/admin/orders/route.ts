import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import {
  createAnonOrUserClient,
  createServiceRoleClient,
  isSchemaMissingError,
} from '@/lib/server/supabaseAdmin';
import { extractBearerToken } from '@/lib/server/auth';
import { orderFromRow } from '@/lib/supabaseMappers';
import { sendOrderLifecycleEmails } from '@/lib/server/emailService';
import { autoSyncPendingCashfreeRefunds } from '@/lib/server/payments/refundSyncService';
import { OrderStatus } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'Pending Payment',
  'Confirmed',
  'Processing',
  'Ready for Pickup',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
];

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const token = extractBearerToken(req) || undefined;
  const serviceClient = createServiceRoleClient();
  const client = serviceClient || createAnonOrUserClient(token);
  if (!client) {
    return NextResponse.json({ error: 'Database client not configured.' }, { status: 503 });
  }

  let { data, error } = await client
    .from('orders')
    .select('*, shipments(*, shipment_events(*))')
    .order('created_at', { ascending: false });

  if (error && isSchemaMissingError(error)) {
    const fallback = await client
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const syncedRows = await autoSyncPendingCashfreeRefunds(serviceClient, data || []);

  return NextResponse.json({
    orders: syncedRows.map(orderFromRow),
    serviceRoleConfigured: Boolean(serviceClient),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      {
        code: 'SERVICE_ROLE_MISSING',
        error: 'SUPABASE_SERVICE_ROLE_KEY is required to update order statuses securely.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const orderStatus = String(body.orderStatus || '').trim() as OrderStatus;

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }
    if (!ALLOWED_ORDER_STATUSES.includes(orderStatus)) {
      return NextResponse.json({ error: 'Invalid order status value.' }, { status: 400 });
    }

    // Never allow admin requests to mutate payment_status / payment_method / payment_provider directly
    const forbiddenPaymentFields = [
      'paymentStatus',
      'payment_status',
      'paymentMethod',
      'payment_method',
      'paymentProvider',
      'payment_provider',
      'gatewayOrderId',
      'gateway_order_id',
      'paymentId',
      'payment_id',
    ];
    if (forbiddenPaymentFields.some((key) => Object.prototype.hasOwnProperty.call(body, key))) {
      return NextResponse.json(
        { error: 'Payment settings on customer orders cannot be changed manually.' },
        { status: 403 }
      );
    }

    const { data: existingOrder, error: fetchErr } = await serviceClient
      .from('orders')
      .select('id, payment_status, order_status')
      .eq('id', orderId)
      .maybeSingle();

    if (fetchErr || !existingOrder) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const isSettledPayment =
      existingOrder.payment_status === 'paid' || existingOrder.payment_status === 'refunded';
    if (isSettledPayment && orderStatus === 'Pending Payment') {
      return NextResponse.json(
        {
          error:
            'Payment has already been completed for this order. Status cannot be changed back to Pending Payment.',
        },
        { status: 400 }
      );
    }

    // Explicitly only updates order_status — never alters payment_status here
    const { data: updated, error } = await serviceClient
      .from('orders')
      .update({ order_status: orderStatus })
      .eq('id', orderId)
      .select('*, shipments(*, shipment_events(*))')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const updatedOrder = orderFromRow(updated);
    await sendOrderLifecycleEmails(updatedOrder, 'status_updated').catch(() => {});

    return NextResponse.json({ order: updatedOrder });
  } catch (err) {
    console.error('PATCH /api/admin/orders error:', err);
    return NextResponse.json({ error: 'Failed to update order.' }, { status: 500 });
  }
}
