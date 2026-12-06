import { Order, PaymentMethod } from '@/types';

export interface AutoPaymentBadge {
  methodLabel: string;
  statusLabel: string;
  badgeText: string;
  sublabel: string;
  tone: 'green' | 'purple' | 'amber' | 'red';
  isManualRefund: boolean;
  isGatewayHeldOrPending: boolean;
  isRefundCompleted: boolean;
}

const MANUAL_STATUSES = new Set(['MANUAL', 'MANUAL_GPAY', 'MANUAL_CASH', 'MANUAL_BANK']);
const HELD_OR_PENDING_STATUSES = new Set(['ONHOLD', 'PENDING', 'INITIATED']);

/** Check whether an order refund row was settled through an offline/manual method (GPay, Cash, Bank). */
export function isManualRefundState(input: {
  refundMethod?: string | null;
  refundStatus?: string | null;
  refundId?: string | null;
}): boolean {
  const method = String(input.refundMethod || '').trim().toLowerCase();
  const status = String(input.refundStatus || '').trim().toUpperCase();
  const refundId = String(input.refundId || '').trim().toUpperCase();
  return (
    method.startsWith('manual_') ||
    MANUAL_STATUSES.has(status) ||
    refundId.startsWith('MANUAL-') ||
    refundId.startsWith('MAN-')
  );
}

/** Human-readable label for the customer's original checkout payment method. */
export function getOriginalPaymentLabel(paymentMethod?: PaymentMethod | string | null): string {
  switch (String(paymentMethod || '').toLowerCase()) {
    case 'cashfree':
      return 'Cashfree Online';
    case 'razorpay':
      return 'Razorpay Online';
    case 'cod':
      return 'Cash on Delivery';
    case 'upi':
      return 'UPI';
    case 'whatsapp':
      return 'WhatsApp / Store';
    default:
      return String(paymentMethod || 'Payment').toUpperCase();
  }
}

/** Short label for the actual payout channel when a refund was issued/queued. */
export function getAutoRefundChannelShortLabel(input: {
  paymentMethod?: PaymentMethod | string | null;
  paymentProvider?: string | null;
  refundMethod?: string | null;
  refundStatus?: string | null;
  refundId?: string | null;
}): string {
  const method = String(input.refundMethod || '').trim().toLowerCase();
  const status = String(input.refundStatus || '').trim().toUpperCase();
  const refundId = String(input.refundId || '').trim().toUpperCase();

  if (method === 'manual_gpay' || status === 'MANUAL_GPAY' || refundId.startsWith('MAN-GPAY')) {
    return 'GPay / UPI';
  }
  if (method === 'manual_cash' || status === 'MANUAL_CASH' || refundId.startsWith('MAN-CASH')) {
    return 'Store Cash';
  }
  if (method === 'manual_bank' || status === 'MANUAL_BANK' || refundId.startsWith('MAN-BANK')) {
    return 'Bank Transfer';
  }
  if (isManualRefundState(input)) {
    return 'Manual Refund';
  }
  if (method === 'cashfree' || input.paymentProvider === 'cashfree' || input.paymentMethod === 'cashfree') {
    return 'Cashfree Gateway';
  }
  if (method === 'razorpay' || input.paymentProvider === 'razorpay' || input.paymentMethod === 'razorpay') {
    return 'Razorpay Gateway';
  }
  return getOriginalPaymentLabel(input.paymentMethod);
}

/** Descriptive channel label shown inside Return/Refund banners and emails. */
export function getAutoRefundChannelDetailedLabel(input: {
  paymentMethod?: PaymentMethod | string | null;
  paymentProvider?: string | null;
  refundMethod?: string | null;
  refundStatus?: string | null;
  refundId?: string | null;
}): string {
  const short = getAutoRefundChannelShortLabel(input);
  if (short === 'GPay / UPI') return 'Manual GPay / UPI';
  if (short === 'Store Cash') return 'Store Cash Handover';
  if (short === 'Bank Transfer') return 'Direct Bank Transfer';
  if (short === 'Manual Refund') return 'Manual Store Refund';
  return short;
}

/** Compute consistent automatic payment/refund display state from order + refund fields. */
export function getAutoPaymentBadge(order: Pick<
  Order,
  'paymentMethod' | 'paymentProvider' | 'paymentStatus' | 'refundStatus' | 'refundMethod' | 'refundId'
>): AutoPaymentBadge {
  const originalMethod = getOriginalPaymentLabel(order.paymentMethod);
  const refundStatusUpper = String(order.refundStatus || '').trim().toUpperCase();
  const manual = isManualRefundState(order);

  if (order.paymentStatus === 'refunded' || manual) {
    if (manual) {
      const channel = getAutoRefundChannelShortLabel(order);
      return {
        methodLabel: channel,
        statusLabel: 'Refunded',
        badgeText: `${channel} (Refunded)`,
        sublabel:
          order.paymentMethod === 'cashfree' || order.paymentMethod === 'razorpay'
            ? `Paid via ${originalMethod}`
            : '',
        tone: 'purple',
        isManualRefund: true,
        isGatewayHeldOrPending: false,
        isRefundCompleted: true,
      };
    }

    if (HELD_OR_PENDING_STATUSES.has(refundStatusUpper)) {
      const statusLabel = refundStatusUpper === 'ONHOLD' ? 'Refund On Hold' : 'Refund Pending';
      return {
        methodLabel: originalMethod,
        statusLabel,
        badgeText: `${originalMethod} (${statusLabel})`,
        sublabel: 'Gateway refund queued',
        tone: 'amber',
        isManualRefund: false,
        isGatewayHeldOrPending: true,
        isRefundCompleted: false,
      };
    }

    if (refundStatusUpper === 'CANCELLED' || refundStatusUpper === 'FAILED') {
      const statusLabel = refundStatusUpper === 'CANCELLED' ? 'Refund Cancelled' : 'Refund Failed';
      return {
        methodLabel: originalMethod,
        statusLabel,
        badgeText: `${originalMethod} (${statusLabel})`,
        sublabel: '',
        tone: 'amber',
        isManualRefund: false,
        isGatewayHeldOrPending: false,
        isRefundCompleted: false,
      };
    }

    return {
      methodLabel: originalMethod,
      statusLabel: 'Refunded',
      badgeText: `${originalMethod} (Refunded)`,
      sublabel: '',
      tone: 'purple',
      isManualRefund: false,
      isGatewayHeldOrPending: false,
      isRefundCompleted: true,
    };
  }

  if (order.paymentStatus === 'paid') {
    return {
      methodLabel: originalMethod,
      statusLabel: 'Paid',
      badgeText: `${originalMethod} (Paid)`,
      sublabel:
        refundStatusUpper === 'CANCELLED'
          ? 'Gateway refund cancelled'
          : refundStatusUpper === 'FAILED'
          ? 'Gateway refund failed'
          : '',
      tone: 'green',
      isManualRefund: false,
      isGatewayHeldOrPending: false,
      isRefundCompleted: false,
    };
  }

  if (order.paymentStatus === 'failed') {
    return {
      methodLabel: originalMethod,
      statusLabel: 'Failed',
      badgeText: `${originalMethod} (Failed)`,
      sublabel: '',
      tone: 'red',
      isManualRefund: false,
      isGatewayHeldOrPending: false,
      isRefundCompleted: false,
    };
  }

  return {
    methodLabel: originalMethod,
    statusLabel: 'Pending',
    badgeText: `${originalMethod} (Pending)`,
    sublabel: '',
    tone: 'amber',
    isManualRefund: false,
    isGatewayHeldOrPending: false,
    isRefundCompleted: false,
  };
}

/** Customer-facing sentence describing return inspection / refund progress cleanly. */
export function getAutoReturnSummaryText(
  order: Order,
  formatPrice: (n: number) => string,
  storeName?: string
): string {
  const badge = getAutoPaymentBadge(order);
  const amountText = formatPrice(order.refundAmount ? order.refundAmount : order.total);

  if (badge.isManualRefund) {
    return `Refund completed via ${getAutoRefundChannelDetailedLabel(order)} (${amountText}).`;
  }
  if (badge.isRefundCompleted) {
    return `Refund completed (${amountText}) via ${getAutoRefundChannelDetailedLabel(order)}.`;
  }
  if (badge.isGatewayHeldOrPending) {
    return `Refund queued by payment gateway (${String(order.refundStatus || 'PENDING').toUpperCase()} • ${amountText}).`;
  }
  if (order.returnStatus === 'Received') {
    return 'Store received & verified your returned item — refund approval in progress.';
  }
  if (order.returnStatus === 'In Transit') {
    return `Return shipped via ${order.returnCourierName || 'Courier'} (Tracking: ${order.returnTrackingNumber || 'N/A'}) — awaiting store receipt.`;
  }
  if (order.returnStatus === 'Dropoff Scheduled') {
    return `Self store drop-off scheduled at ${storeName || 'store'} — bring your Order ID.`;
  }
  if (order.returnStatus === 'Approved') {
    return 'Return approved by admin! Please return product to our store or ship via courier and enter your Return Courier Details.';
  }
  if (order.returnStatus === 'Rejected') {
    return 'Return request was not approved by store review.';
  }
  if (order.refundStatus === 'CANCELLED') {
    return 'Previous gateway refund request was cancelled; original payment remains settled.';
  }
  return 'Return submitted — waiting for admin review of your reason & photos.';
}
