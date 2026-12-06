import { constantTimeEqual, hmacSha256Base64 } from '@/lib/server/crypto';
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

const CASHFREE_API_VERSION = '2023-08-01';

export class CashfreeAdapter implements PaymentProvider {
  readonly name = 'cashfree' as const;

  private getCredentials() {
    const appId = getFirstServerEnv(['CASHFREE_APP_ID', 'CASHFREE_CLIENT_ID']);
    const secretKey = getFirstServerEnv(['CASHFREE_SECRET_KEY', 'CASHFREE_CLIENT_SECRET']);
    const explicitWebhookSecret = getServerEnv('CASHFREE_WEBHOOK_SECRET');
    const webhookSecret = explicitWebhookSecret || secretKey;
    const envRaw = (getServerEnv('CASHFREE_ENVIRONMENT') || 'sandbox').toLowerCase();
    const environment: 'sandbox' | 'production' = envRaw === 'production' ? 'production' : 'sandbox';
    const baseUrl =
      environment === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

    const keyLooksLikeSandbox = /^TEST/i.test(appId) || /_test_/i.test(secretKey);
    const keyLooksLikeProd = /_prod_/i.test(secretKey);
    let mismatchReason = '';
    if (appId && secretKey) {
      if (environment === 'production' && keyLooksLikeSandbox) {
        mismatchReason =
          'CASHFREE_ENVIRONMENT is set to production, but Sandbox (TEST) keys are still configured.';
      } else if (environment === 'sandbox' && keyLooksLikeProd) {
        mismatchReason =
          'CASHFREE_ENVIRONMENT is set to sandbox, but Production (_prod_) secret key is configured.';
      }
    }

    return {
      appId,
      secretKey,
      webhookSecret,
      hasDistinctWebhookSecret: Boolean(explicitWebhookSecret),
      environment,
      baseUrl,
      mismatchReason,
    };
  }

  getReadinessDetails() {
    const creds = this.getCredentials();
    const configured = Boolean(creds.appId && creds.secretKey);
    return {
      environment: creds.environment,
      configured,
      keyModeMatchesEnvironment: configured && !creds.mismatchReason,
      mismatchReason: creds.mismatchReason || null,
      hasDistinctWebhookSecret: creds.hasDistinctWebhookSecret,
      webhookVerificationReady: Boolean(creds.webhookSecret),
      active: configured && !creds.mismatchReason,
    };
  }

  getStatus(): ProviderAvailabilityStatus {
    const { appId, secretKey, environment, mismatchReason } = this.getCredentials();
    const missingKeys: string[] = [];
    if (!appId) missingKeys.push('CASHFREE_APP_ID');
    if (!secretKey) missingKeys.push('CASHFREE_SECRET_KEY');

    const active = Boolean(appId && secretKey && !mismatchReason);
    return {
      provider: 'cashfree',
      active,
      environment: active ? environment : 'unconfigured',
      missingKeys,
      publicConfig: { environment },
      message: mismatchReason
        ? mismatchReason
        : active
        ? environment === 'sandbox'
          ? 'Cashfree Sandbox (Test Mode) payment service is active.'
          : 'Cashfree Live Production payment service is active.'
        : 'Cashfree is inactive until CASHFREE_APP_ID and CASHFREE_SECRET_KEY are configured.',
    };
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const { appId, secretKey, baseUrl, environment, mismatchReason } = this.getCredentials();
    const amountInr = Math.round(Number(input.amountInr) * 100) / 100;

    if (!appId || !secretKey || mismatchReason) {
      return {
        ok: false,
        active: false,
        provider: 'cashfree',
        amount: amountInr,
        currency: 'INR',
        code: mismatchReason ? 'ENVIRONMENT_KEY_MISMATCH' : 'PAYMENT_NOT_CONFIGURED',
        error:
          mismatchReason ||
          'Cashfree credentials (CASHFREE_APP_ID, CASHFREE_SECRET_KEY) are not configured.',
      };
    }

    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      return {
        ok: false,
        active: true,
        provider: 'cashfree',
        amount: 0,
        currency: 'INR',
        error: 'Order amount must be greater than ₹0.',
      };
    }

    const baseCfOrderId = input.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    const buildPayload = (cfOrderId: string) => ({
      order_id: cfOrderId,
      order_amount: Number(amountInr.toFixed(2)),
      order_currency: input.currency || 'INR',
      customer_details: {
        customer_id: (input.customer.id || input.orderId).replace(/[^a-zA-Z0-9_-]/g, '_'),
        customer_name: input.customer.name,
        customer_email: input.customer.email,
        customer_phone: input.customer.phone.replace(/\D/g, '').slice(-10) || '9999999999',
      },
      order_meta: {
        ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
        ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
      },
      order_note: `Order ${input.orderNumber}`,
    });

    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': CASHFREE_API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify(buildPayload(baseCfOrderId)),
    });

    let data = await res.json();

    // Handle idempotent retry when customer cancelled or re-clicked Pay after initial order creation
    if (
      !res.ok &&
      (res.status === 409 ||
        data?.code === 'order_already_exists' ||
        /already\s*(present|exists?)/i.test(String(data?.message || '')))
    ) {
      const existingRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(baseCfOrderId)}`, {
        method: 'GET',
        headers: {
          'x-api-version': CASHFREE_API_VERSION,
          'x-client-id': appId,
          'x-client-secret': secretKey,
        },
      });
      const existing = await existingRes.json().catch(() => null);

      if (existingRes.ok && existing?.order_id) {
        if (existing.order_status === 'PAID') {
          return {
            ok: true,
            active: true,
            provider: 'cashfree',
            gatewayOrderId: String(existing.order_id),
            amount: amountInr,
            currency: String(existing.order_currency || 'INR'),
            checkoutPayload: {
              orderId: existing.order_id,
              alreadyPaid: true,
              environment,
            },
          };
        }

        if (
          existing.order_status === 'ACTIVE' &&
          existing.payment_session_id &&
          Math.abs(Number(existing.order_amount) - Number(amountInr.toFixed(2))) < 0.01
        ) {
          return {
            ok: true,
            active: true,
            provider: 'cashfree',
            gatewayOrderId: String(existing.order_id),
            paymentSessionId: String(existing.payment_session_id),
            amount: amountInr,
            currency: String(existing.order_currency || 'INR'),
            checkoutPayload: {
              orderId: existing.order_id,
              paymentSessionId: existing.payment_session_id,
              environment,
            },
          };
        }

        // Expired/Terminated or changed amount -> create fresh retry attempt ID
        const retryCfOrderId = `${baseCfOrderId}_R${Date.now().toString(36).slice(-5)}`;
        const retryRes = await fetch(`${baseUrl}/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-version': CASHFREE_API_VERSION,
            'x-client-id': appId,
            'x-client-secret': secretKey,
          },
          body: JSON.stringify(buildPayload(retryCfOrderId)),
        });
        const retryData = await retryRes.json();
        if (retryRes.ok && retryData?.order_id) {
          data = retryData;
          return {
            ok: true,
            active: true,
            provider: 'cashfree',
            gatewayOrderId: String(data.order_id),
            paymentSessionId: data.payment_session_id ? String(data.payment_session_id) : undefined,
            amount: amountInr,
            currency: String(data.order_currency || 'INR'),
            checkoutPayload: {
              orderId: data.order_id,
              paymentSessionId: data.payment_session_id,
              environment,
            },
          };
        }
        data = retryData;
      }
    }

    if (!res.ok || !data?.order_id) {
      return {
        ok: false,
        active: true,
        provider: 'cashfree',
        amount: amountInr,
        currency: 'INR',
        error: data?.message || 'Failed to create Cashfree order.',
      };
    }

    return {
      ok: true,
      active: true,
      provider: 'cashfree',
      gatewayOrderId: String(data.order_id),
      paymentSessionId: data.payment_session_id ? String(data.payment_session_id) : undefined,
      amount: amountInr,
      currency: String(data.order_currency || 'INR'),
      checkoutPayload: {
        orderId: data.order_id,
        paymentSessionId: data.payment_session_id,
        environment,
      },
    };
  }

  async verifyPayment(input: VerifyGatewayPaymentInput): Promise<VerifyGatewayPaymentResult> {
    const { appId, secretKey, baseUrl } = this.getCredentials();
    if (!appId || !secretKey) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        gatewayOrderId: input.gatewayOrderId,
        status: 'pending',
        error: 'Cashfree credentials are not configured.',
      };
    }

    const res = await fetch(`${baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}`, {
      method: 'GET',
      headers: {
        'x-api-version': CASHFREE_API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
    });

    const data = await res.json();
    if (!res.ok || !data?.order_status) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        gatewayOrderId: input.gatewayOrderId,
        status: 'failed',
        error: data?.message || 'Unable to verify Cashfree order status.',
      };
    }

    const paidAmount = Number(data.order_amount) || 0;
    const expectedAmount = Math.round(input.expectedAmountInr * 100) / 100;
    if (data.order_status === 'PAID' && Math.abs(paidAmount - expectedAmount) < 0.01) {
      let resolvedPaymentId = String(data.cf_order_id || input.gatewayPaymentId || data.order_id);
      try {
        const payRes = await fetch(
          `${baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}/payments`,
          {
            method: 'GET',
            headers: {
              'x-api-version': CASHFREE_API_VERSION,
              'x-client-id': appId,
              'x-client-secret': secretKey,
            },
          }
        );
        if (payRes.ok) {
          const payments = await payRes.json();
          if (Array.isArray(payments)) {
            const successPayment =
              payments.find((p) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS') ||
              payments[0];
            if (successPayment?.cf_payment_id) {
              resolvedPaymentId = String(successPayment.cf_payment_id);
            }
          }
        }
      } catch {
        // Fallback to cf_order_id if payments list lookup fails
      }

      return {
        ok: true,
        verified: true,
        provider: 'cashfree',
        gatewayOrderId: String(data.order_id),
        gatewayPaymentId: resolvedPaymentId,
        status: 'paid',
      };
    }

    return {
      ok: false,
      verified: false,
      provider: 'cashfree',
      gatewayOrderId: String(data.order_id || input.gatewayOrderId),
      status: data.order_status === 'EXPIRED' || data.order_status === 'TERMINATED' ? 'failed' : 'pending',
      error: `Cashfree order status is ${data.order_status}.`,
    };
  }

  async handleWebhook(params: {
    rawBody: string;
    headers: Record<string, string>;
  }): Promise<WebhookParseResult> {
    const { webhookSecret, secretKey } = this.getCredentials();
    if (!webhookSecret && !secretKey) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        error: 'CASHFREE_WEBHOOK_SECRET / CASHFREE_SECRET_KEY is not configured.',
      };
    }

    const signature =
      params.headers['x-webhook-signature'] || params.headers['X-Webhook-Signature'] || '';
    const timestamp =
      params.headers['x-webhook-timestamp'] || params.headers['X-Webhook-Timestamp'] || '';

    if (!signature || !timestamp) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        error: 'Missing Cashfree webhook signature or timestamp headers.',
      };
    }

    // Reject stale replay timestamps outside +/- 15 minutes
    const rawTs = Number(timestamp.trim());
    if (!Number.isFinite(rawTs)) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        error: 'Malformed Cashfree webhook timestamp.',
      };
    }
    const tsMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    if (Math.abs(Date.now() - tsMs) > 15 * 60 * 1000) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        error: 'Expired Cashfree webhook timestamp (possible replay attempt).',
      };
    }

    const signedPayload = `${timestamp}${params.rawBody}`;
    const candidateSecrets = Array.from(new Set([webhookSecret, secretKey].filter(Boolean)));
    let signatureMatched = false;
    for (const candidateSecret of candidateSecrets) {
      const expected = await hmacSha256Base64(candidateSecret, signedPayload);
      if (constantTimeEqual(expected, signature.trim())) {
        signatureMatched = true;
        break;
      }
    }

    if (!signatureMatched) {
      return {
        ok: false,
        verified: false,
        provider: 'cashfree',
        error: 'Invalid Cashfree webhook signature.',
      };
    }

    const body = JSON.parse(params.rawBody);
    const eventType = String(body.type || '');
    const orderData = body.data?.order || {};
    const paymentData = body.data?.payment || {};
    const refundData = body.data?.refund || {};

    let paymentStatus: WebhookParseResult['paymentStatus'] = 'pending';
    if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' || paymentData.payment_status === 'SUCCESS') {
      paymentStatus = 'paid';
    } else if (eventType === 'PAYMENT_FAILED_WEBHOOK' || paymentData.payment_status === 'FAILED') {
      paymentStatus = 'failed';
    } else if (eventType === 'REFUND_STATUS_WEBHOOK' || refundData?.refund_id) {
      const refStatus = String(refundData?.refund_status || '').toUpperCase();
      paymentStatus = refStatus === 'CANCELLED' || refStatus === 'FAILED' ? 'paid' : 'refunded';
    }

    const eventId =
      params.headers['x-idempotency-key'] ||
      `${eventType}:${refundData?.cf_refund_id || paymentData.cf_payment_id || orderData.order_id || timestamp}`;

    const resolvedAmount =
      refundData?.refund_amount != null
        ? Number(refundData.refund_amount)
        : paymentData.payment_amount != null
        ? Number(paymentData.payment_amount)
        : undefined;

    return {
      ok: true,
      verified: true,
      provider: 'cashfree',
      eventId,
      eventType,
      gatewayOrderId: orderData.order_id || refundData?.order_id,
      gatewayPaymentId: paymentData.cf_payment_id ? String(paymentData.cf_payment_id) : undefined,
      paymentStatus,
      refundId: refundData?.refund_id ? String(refundData.refund_id) : undefined,
      refundStatus: refundData?.refund_status ? String(refundData.refund_status).toUpperCase() : undefined,
      statusDescription: refundData?.status_description ? String(refundData.status_description) : undefined,
      amountInr: resolvedAmount,
      payloadSummary: {
        type: eventType,
        orderId: orderData.order_id || refundData?.order_id,
        paymentStatus: paymentData.payment_status,
        refundStatus: refundData?.refund_status,
        statusDescription: refundData?.status_description,
      },
    };
  }

  async getRefunds(gatewayOrderId: string): Promise<{
    ok: boolean;
    active: boolean;
    refunds: Array<{
      refundId: string;
      cfRefundId: string;
      amountInr: number;
      status: string;
      statusDescription: string;
      arn: string | null;
      createdAt: string | null;
      processedAt: string | null;
    }>;
    error?: string;
  }> {
    const { appId, secretKey, baseUrl } = this.getCredentials();
    if (!appId || !secretKey) {
      return {
        ok: false,
        active: false,
        refunds: [],
        error: 'Cashfree credentials are not configured.',
      };
    }

    const res = await fetch(`${baseUrl}/orders/${encodeURIComponent(gatewayOrderId)}/refunds`, {
      method: 'GET',
      headers: {
        'x-api-version': CASHFREE_API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        active: true,
        refunds: [],
        error: data?.message || 'Unable to fetch refunds from Cashfree.',
      };
    }

    const list = Array.isArray(data) ? data : [];
    const refunds = list
      .map((r) => ({
        refundId: String(r.refund_id || r.cf_refund_id || ''),
        cfRefundId: String(r.cf_refund_id || ''),
        amountInr: Number(r.refund_amount) || 0,
        status: String(r.refund_status || 'PENDING').toUpperCase(),
        statusDescription: String(r.status_description || ''),
        arn: r.refund_arn ? String(r.refund_arn) : null,
        createdAt: r.created_at ? String(r.created_at) : null,
        processedAt: r.processed_at ? String(r.processed_at) : null,
      }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return { ok: true, active: true, refunds };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const { appId, secretKey, baseUrl } = this.getCredentials();
    if (!appId || !secretKey) {
      return {
        ok: false,
        active: false,
        provider: 'cashfree',
        error: 'Cashfree credentials are not configured.',
      };
    }

    const res = await fetch(`${baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': CASHFREE_API_VERSION,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify({
        refund_amount: Number((Math.round(input.amountInr * 100) / 100).toFixed(2)),
        refund_id: input.refundId,
        refund_note: input.reason || 'Admin initiated refund',
        refund_speed: input.refundSpeed || 'STANDARD',
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        active: true,
        provider: 'cashfree',
        error: data?.message || 'Failed to initiate Cashfree refund.',
      };
    }

    return {
      ok: true,
      active: true,
      provider: 'cashfree',
      refundId: String(data.refund_id || input.refundId),
      gatewayRefundId: data.cf_refund_id ? String(data.cf_refund_id) : undefined,
      status: String(data.refund_status || 'PENDING').toUpperCase(),
      statusDescription: data.status_description ? String(data.status_description) : undefined,
      arn: data.refund_arn ? String(data.refund_arn) : null,
      amountInr: data.refund_amount != null ? Number(data.refund_amount) : input.amountInr,
    };
  }

  async cancelRefund(
    gatewayOrderId: string,
    refundId: string,
    remarks = 'Merchant stopped on-hold/pending Cashfree refund'
  ): Promise<{
    ok: boolean;
    active: boolean;
    cancelledOnGateway: boolean;
    status?: string;
    statusDescription?: string;
    error?: string;
  }> {
    const { appId, secretKey, baseUrl } = this.getCredentials();
    if (!appId || !secretKey) {
      return {
        ok: false,
        active: false,
        cancelledOnGateway: false,
        error: 'Cashfree credentials are not configured.',
      };
    }

    const res = await fetch(
      `${baseUrl}/orders/${encodeURIComponent(gatewayOrderId)}/refunds/${encodeURIComponent(refundId)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': CASHFREE_API_VERSION,
          'x-client-id': appId,
          'x-client-secret': secretKey,
        },
        body: JSON.stringify({
          refund_status: 'CANCELLED',
          remarks,
        }),
      }
    );

    const data = await res.json().catch(() => null);
    const status = String(data?.refund_status || '').toUpperCase();
    if (!res.ok) {
      return {
        ok: false,
        active: true,
        cancelledOnGateway: false,
        status: status || undefined,
        error: data?.message || `Cashfree API declined refund cancellation (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      active: true,
      cancelledOnGateway: status === 'CANCELLED',
      status: status || 'CANCELLED',
      statusDescription: data?.status_description
        ? String(data.status_description)
        : 'Refund cancelled on Cashfree',
    };
  }
}
