import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { paymentService } from '@/lib/server/payments/paymentService';
import { calculateAuthoritativeOrderQuote } from '@/lib/server/shippingService';
import { sendOrderLifecycleEmails } from '@/lib/server/emailService';
import { createServiceRoleClient, isSchemaMissingError } from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import { DeliveryMethodCode, OrderStatus, PaymentMethod } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_METHODS: DeliveryMethodCode[] = [
  'st_courier',
  'professional_courier',
  'india_post',
  'local_pickup',
];

const ALLOWED_PAYMENT_METHODS: PaymentMethod[] = [
  'razorpay',
  'cashfree',
  'cod',
  'whatsapp',
  'upi',
];

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json(
      { error: auth.error || 'Please sign in to place an order.' },
      { status: 401 }
    );
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      {
        code: 'SERVICE_ROLE_MISSING',
        error:
          'Server database service role key (SUPABASE_SERVICE_ROLE_KEY) is not configured. Order creation requires server verification.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();

    const customerName = String(body.customer?.name || '').trim();
    const customerEmail = String(auth.user.email || body.customer?.email || '').trim();
    const customerPhone = String(body.customer?.phone || '').trim();
    if (!customerName || !customerEmail || !customerPhone) {
      return NextResponse.json(
        { error: 'Full name, email, and phone number are required.' },
        { status: 400 }
      );
    }

    const deliveryMethodCode = String(body.deliveryMethodCode || '') as DeliveryMethodCode;
    if (!ALLOWED_METHODS.includes(deliveryMethodCode)) {
      return NextResponse.json({ error: 'Please select a valid delivery method.' }, { status: 400 });
    }

    const shippingAddress = body.shippingAddress || {};
    const pincode = String(shippingAddress.pincode || body.pincode || '').trim();

    if (deliveryMethodCode !== 'local_pickup') {
      if (
        !String(shippingAddress.street || '').trim() ||
        !String(shippingAddress.city || '').trim() ||
        !String(shippingAddress.state || '').trim()
      ) {
        return NextResponse.json(
          { error: 'Full street address, city, state, and PIN code are required for courier delivery.' },
          { status: 400 }
        );
      }
    }

    const paymentMethod = String(body.paymentMethod || 'cod') as PaymentMethod;
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json({ error: 'Invalid payment method selected.' }, { status: 400 });
    }

    // Verify online payment gateway availability BEFORE creating order
    const gatewayStatuses = paymentService.getAllStatuses();
    if (paymentMethod === 'razorpay' && !gatewayStatuses.razorpay.active) {
      return NextResponse.json(
        {
          code: 'PAYMENT_NOT_CONFIGURED',
          error: gatewayStatuses.razorpay.message,
        },
        { status: 503 }
      );
    }
    if (paymentMethod === 'cashfree' && !gatewayStatuses.cashfree.active) {
      return NextResponse.json(
        {
          code: 'PAYMENT_NOT_CONFIGURED',
          error: gatewayStatuses.cashfree.message,
        },
        { status: 503 }
      );
    }

    const quoteResult = await calculateAuthoritativeOrderQuote({
      client: serviceClient,
      items: Array.isArray(body.items) ? body.items : [],
      couponCode: body.couponCode || null,
      deliveryMethodCode,
      pincode,
      customerLatitude:
        body.customerLatitude !== undefined && body.customerLatitude !== null
          ? Number(body.customerLatitude)
          : null,
      customerLongitude:
        body.customerLongitude !== undefined && body.customerLongitude !== null
          ? Number(body.customerLongitude)
          : null,
    });

    if (!quoteResult.ok) {
      return NextResponse.json({ error: quoteResult.error }, { status: quoteResult.status });
    }

    const quote = quoteResult.quote;

    // Reject client-tampered shipping fees or order totals explicitly and return authoritative quote
    if (
      body.clientSubmittedShippingFee !== undefined &&
      body.clientSubmittedShippingFee !== null &&
      Math.abs(Number(body.clientSubmittedShippingFee) - quote.shippingFee) > 0.01
    ) {
      return NextResponse.json(
        {
          code: 'PRICE_MISMATCH',
          error: `Submitted shipping charge (₹${body.clientSubmittedShippingFee}) does not match server-calculated shipping charge (₹${quote.shippingFee}).`,
          recalculatedQuote: quote,
        },
        { status: 400 }
      );
    }

    if (
      body.clientSubmittedTotal !== undefined &&
      body.clientSubmittedTotal !== null &&
      Math.abs(Number(body.clientSubmittedTotal) - quote.total) > 0.01
    ) {
      return NextResponse.json(
        {
          code: 'PRICE_MISMATCH',
          error: `Submitted order total (₹${body.clientSubmittedTotal}) does not match server-calculated total (₹${quote.total}).`,
          recalculatedQuote: quote,
        },
        { status: 400 }
      );
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const orderNumber = `B2B-${randomSuffix}`;

    const isGatewayMethod = paymentMethod === 'razorpay' || paymentMethod === 'cashfree';
    const initialOrderStatus: OrderStatus = isGatewayMethod ? 'Pending Payment' : 'Processing';
    const initialPaymentStatus = 'pending';
    const callConfirmationRequested = body.callConfirmationRequested !== false;

    const { error: rpcErr } = await serviceClient.rpc('create_verified_order', {
      p_order_id: orderId,
      p_order_number: orderNumber,
      p_user_id: auth.user.id,
      p_customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
      },
      p_shipping_address: {
        id: String(shippingAddress.id || 'addr-checkout'),
        name: String(shippingAddress.name || customerName),
        phone: String(shippingAddress.phone || customerPhone),
        street:
          String(shippingAddress.street || '').trim() ||
          quote.deliverySnapshot.pickupAddress ||
          'In-Store Self Collection',
        city: String(shippingAddress.city || '').trim(),
        state: String(shippingAddress.state || '').trim(),
        pincode: quote.deliverySnapshot.pincode || pincode || '',
        landmark: String(shippingAddress.landmark || '').trim(),
      },
      p_items: quote.items,
      p_subtotal: quote.subtotal,
      p_discount: quote.discount,
      p_coupon_code: quote.couponCode,
      p_shipping_fee: quote.shippingFee,
      p_tax: quote.tax,
      p_total: quote.total,
      p_delivery_method_code: quote.deliveryMethodCode,
      p_delivery_method_name: quote.deliveryMethodName,
      p_delivery_snapshot: quote.deliverySnapshot,
      p_shipping_pincode: quote.deliverySnapshot.pincode || null,
      p_pickup_store_id: quote.deliverySnapshot.pickupStoreId || null,
      p_pickup_distance_km:
        quote.deliverySnapshot.distanceKm !== undefined ? quote.deliverySnapshot.distanceKm : null,
      p_payment_method: paymentMethod,
      p_payment_provider: isGatewayMethod ? paymentMethod : null,
      p_payment_status: initialPaymentStatus,
      p_order_status: initialOrderStatus,
    });

    if (rpcErr) {
      if (isSchemaMissingError(rpcErr)) {
        return NextResponse.json(
          {
            code: 'MIGRATION_REQUIRED',
            error: 'Please apply the SQL migrations in supabase/migrations/ before creating orders.',
          },
          { status: 503 }
        );
      }
      const status = /Insufficient stock/i.test(rpcErr.message) ? 409 : 400;
      return NextResponse.json({ error: rpcErr.message }, { status });
    }

    await serviceClient
      .from('orders')
      .update({ call_confirmation_requested: callConfirmationRequested })
      .eq('id', orderId);

    const { data: createdRow, error: fetchErr } = await serviceClient
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .single();

    if (fetchErr || !createdRow) {
      return NextResponse.json(
        { error: 'Order was created but could not be reloaded.' },
        { status: 500 }
      );
    }

    const createdOrder = orderFromRow(createdRow);
    await sendOrderLifecycleEmails(createdOrder, 'created').catch(() => {});

    return NextResponse.json({ order: createdOrder }, { status: 201 });
  } catch (err) {
    console.error('POST /api/orders/create error:', err);
    return NextResponse.json({ error: 'Failed to create order.' }, { status: 500 });
  }
}
