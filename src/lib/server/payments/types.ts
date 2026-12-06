export type GatewayProviderName = 'razorpay' | 'cashfree';

export interface ProviderAvailabilityStatus {
  provider: GatewayProviderName;
  active: boolean;
  environment?: 'sandbox' | 'production' | 'configured' | 'unconfigured';
  missingKeys: string[];
  publicConfig: {
    keyId?: string;
    environment?: string;
  };
  message: string;
}

export interface CreateGatewayOrderInput {
  orderId: string;
  orderNumber: string;
  amountInr: number;
  currency?: string;
  customer: {
    id?: string;
    name: string;
    email: string;
    phone: string;
  };
  returnUrl?: string;
  notifyUrl?: string;
}

export interface CreateGatewayOrderResult {
  ok: boolean;
  active: boolean;
  provider: GatewayProviderName;
  gatewayOrderId?: string;
  amount: number;
  currency: string;
  paymentSessionId?: string;
  checkoutPayload?: Record<string, unknown>;
  error?: string;
  code?: string;
}

export interface VerifyGatewayPaymentInput {
  orderId: string;
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  signature?: string;
  expectedAmountInr: number;
}

export interface VerifyGatewayPaymentResult {
  ok: boolean;
  verified: boolean;
  provider: GatewayProviderName;
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  status: 'paid' | 'pending' | 'failed';
  error?: string;
}

export interface WebhookParseResult {
  ok: boolean;
  verified: boolean;
  provider: GatewayProviderName;
  eventId?: string;
  eventType?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  internalOrderId?: string;
  paymentStatus?: 'paid' | 'failed' | 'refunded' | 'pending';
  refundId?: string;
  refundStatus?: string;
  statusDescription?: string;
  amountInr?: number;
  payloadSummary?: Record<string, unknown>;
  error?: string;
}

export interface RefundPaymentInput {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  amountInr: number;
  refundId: string;
  reason?: string;
  refundSpeed?: 'STANDARD' | 'INSTANT';
}

export interface RefundPaymentResult {
  ok: boolean;
  active: boolean;
  provider: GatewayProviderName;
  refundId?: string;
  gatewayRefundId?: string;
  status?: string;
  statusDescription?: string;
  arn?: string | null;
  amountInr?: number;
  error?: string;
}

export interface PaymentProvider {
  readonly name: GatewayProviderName;
  getStatus(): ProviderAvailabilityStatus;
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifyPayment(input: VerifyGatewayPaymentInput): Promise<VerifyGatewayPaymentResult>;
  handleWebhook(params: {
    rawBody: string;
    headers: Record<string, string>;
  }): Promise<WebhookParseResult>;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
}
