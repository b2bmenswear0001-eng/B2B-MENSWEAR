import { constantTimeEqual, hmacSha256Hex } from '@/lib/server/crypto';
import { getFirstServerEnv, getServerEnv } from '@/lib/server/env';
import {
  CreateGatewayOrderInput,
  CreateGatewayOrderResult,
  PaymentProvider,
  ProviderAvailabilityStatus,
  RefundPaymentInput,
  RefundPaymentResult,
  VerifyGatewayPaymentInput,
  VerifyGatewayPaymentResult,
  WebhookParseResult,
} from './types';

function encodeBasicAuth(keyId: string, keySecret: string): string {
  const bytes = new TextEncoder().encode(`${keyId}:${keySecret}`);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `Basic ${btoa(binary)}`;
}

export class RazorpayAdapter implements PaymentProvider {
  readonly name = 'razorpay' as const;

  private getCredentials() {
    const keyId = getFirstServerEnv(['RAZORPAY_KEY_ID', 'NEXT_PUBLIC_RAZORPAY_KEY_ID']);
    const keySecret = getServerEnv('RAZORPAY_KEY_SECRET');
    const webhookSecret = getServerEnv('RAZORPAY_WEBHOOK_SECRET');
    return { keyId, keySecret, webhookSecret };
  }

  getStatus(): ProviderAvailabilityStatus {
    const { keyId, keySecret, webhookSecret } = this.getCredentials();
    const missingKeys: string[] = [];
    if (!keyId) missingKeys.push('RAZORPAY_KEY_ID');
    if (!keySecret) missingKeys.push('RAZORPAY_KEY_SECRET');
    if (!webhookSecret) missingKeys.push('RAZORPAY_WEBHOOK_SECRET');

    const active = Boolean(keyId && keySecret);
    return {
      provider: 'razorpay',
      active,
      environment: active ? 'configured' : 'unconfigured',
      missingKeys,
      publicConfig: active ? { keyId } : {},
      message: active
        ? webhookSecret
          ? 'Razorpay server order creation and webhook verification are configured.'
          : 'Razorpay order creation is active; add RAZORPAY_WEBHOOK_SECRET before live launch.'
        : 'Razorpay is inactive until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are configured.',
    };
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const { keyId, keySecret } = this.getCredentials();
    const amountPaise = Math.round(Number(input.amountInr) * 100);

    if (!keyId || !keySecret) {
      return {
        ok: false,
        active: false,
        provider: 'razorpay',
        amount: amountPaise,
        currency: 'INR',
        code: 'PAYMENT_NOT_CONFIGURED',
        error: 'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured.',
      };
    }

    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      return {
        ok: false,
        active: true,
        provider: 'razorpay',
        amount: 0,
        currency: 'INR',
        error: 'Payable order amount must be greater than ₹0.',
      };
    }

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: encodeBasicAuth(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: input.currency || 'INR',
        receipt: input.orderNumber,
        notes: {
          internal_order_id: input.orderId,
          order_number: input.orderNumber,
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || !data?.id) {
      return {
        ok: false,
        active: true,
        provider: 'razorpay',
        amount: amountPaise,
        currency: 'INR',
        error: data?.error?.description || 'Failed to create Razorpay order.',
      };
    }

    return {
      ok: true,
      active: true,
      provider: 'razorpay',
      gatewayOrderId: String(data.id),
      amount: amountPaise,
      currency: String(data.currency || 'INR'),
      checkoutPayload: {
        key: keyId,
        order_id: data.id,
        amount: amountPaise,
        currency: data.currency || 'INR',
      },
    };
  }

  async verifyPayment(input: VerifyGatewayPaymentInput): Promise<VerifyGatewayPaymentResult> {
    const { keySecret } = this.getCredentials();
    if (!keySecret) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        gatewayOrderId: input.gatewayOrderId,
        status: 'pending',
        error: 'RAZORPAY_KEY_SECRET is not configured.',
      };
    }

    if (!input.gatewayOrderId || !input.gatewayPaymentId || !input.signature) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        gatewayOrderId: input.gatewayOrderId,
        status: 'failed',
        error: 'Missing Razorpay payment signature fields.',
      };
    }

    const payload = `${input.gatewayOrderId}|${input.gatewayPaymentId}`;
    const expectedSignature = await hmacSha256Hex(keySecret, payload);

    if (!constantTimeEqual(expectedSignature, input.signature.trim())) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        status: 'failed',
        error: 'Razorpay payment signature verification failed.',
      };
    }

    return {
      ok: true,
      verified: true,
      provider: 'razorpay',
      gatewayOrderId: input.gatewayOrderId,
      gatewayPaymentId: input.gatewayPaymentId,
      status: 'paid',
    };
  }

  async handleWebhook(params: {
    rawBody: string;
    headers: Record<string, string>;
  }): Promise<WebhookParseResult> {
    const { webhookSecret } = this.getCredentials();
    if (!webhookSecret) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        error: 'RAZORPAY_WEBHOOK_SECRET is not configured.',
      };
    }

    const signature =
      params.headers['x-razorpay-signature'] || params.headers['X-Razorpay-Signature'] || '';
    if (!signature) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        error: 'Missing x-razorpay-signature header.',
      };
    }

    const expected = await hmacSha256Hex(webhookSecret, params.rawBody);
    if (!constantTimeEqual(expected, signature.trim())) {
      return {
        ok: false,
        verified: false,
        provider: 'razorpay',
        error: 'Invalid Razorpay webhook signature.',
      };
    }

    const body = JSON.parse(params.rawBody);
    const eventType = String(body.event || '');
    const paymentEntity = body.payload?.payment?.entity;
    const orderEntity = body.payload?.order?.entity;
    const gatewayOrderId = paymentEntity?.order_id || orderEntity?.id;
    const gatewayPaymentId = paymentEntity?.id;
    const internalOrderId =
      paymentEntity?.notes?.internal_order_id || orderEntity?.notes?.internal_order_id;
    const amountInr =
      paymentEntity?.amount != null ? Math.round((Number(paymentEntity.amount) / 100) * 100) / 100 : undefined;

    let paymentStatus: WebhookParseResult['paymentStatus'] = 'pending';
    if (eventType === 'payment.captured' || eventType === 'order.paid') paymentStatus = 'paid';
    else if (eventType === 'payment.failed') paymentStatus = 'failed';
    else if (eventType === 'refund.processed') paymentStatus = 'refunded';

    const eventId =
      params.headers['x-razorpay-event-id'] ||
      `${eventType}:${gatewayPaymentId || gatewayOrderId || body.created_at || ''}`;

    return {
      ok: true,
      verified: true,
      provider: 'razorpay',
      eventId,
      eventType,
      gatewayOrderId,
      gatewayPaymentId,
      internalOrderId,
      paymentStatus,
      amountInr,
      payloadSummary: {
        event: eventType,
        gatewayOrderId,
        gatewayPaymentId,
        status: paymentEntity?.status || orderEntity?.status,
      },
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const { keyId, keySecret } = this.getCredentials();
    if (!keyId || !keySecret) {
      return {
        ok: false,
        active: false,
        provider: 'razorpay',
        error: 'Razorpay credentials are not configured.',
      };
    }

    const amountPaise = Math.round(Number(input.amountInr) * 100);
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.gatewayPaymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: encodeBasicAuth(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        receipt: input.refundId,
        notes: input.reason ? { reason: input.reason } : undefined,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data?.id) {
      return {
        ok: false,
        active: true,
        provider: 'razorpay',
        error: data?.error?.description || 'Failed to initiate Razorpay refund.',
      };
    }

    return {
      ok: true,
      active: true,
      provider: 'razorpay',
      refundId: String(data.id),
      status: String(data.status || 'processed'),
    };
  }
}
