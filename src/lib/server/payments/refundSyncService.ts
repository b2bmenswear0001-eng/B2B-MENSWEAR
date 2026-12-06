import { SupabaseClient } from '@supabase/supabase-js';
import { CashfreeAdapter } from './cashfreeAdapter';
import { isManualRefundState } from '@/lib/orderStatus';

const cashfreeAdapter = new CashfreeAdapter();

export interface RefundSyncOutcome {
  ok: boolean;
  active: boolean;
  updated: boolean;
  row: Record<string, any>;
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
  message: string;
  error?: string;
}

const UNRESOLVED_GATEWAY_STATUSES = new Set(['ONHOLD', 'PENDING', 'INITIATED']);

/** Whether an order row has an in-flight Cashfree refund that should be auto-synced on load. */
export function needsAutoRefundSync(order: Record<string, any>): boolean {
  const provider = order.payment_provider || order.payment_method;
  if (provider !== 'cashfree') return false;
  if (
    isManualRefundState({
      refundMethod: order.refund_method,
      refundStatus: order.refund_status,
      refundId: order.refund_id,
    })
  ) {
    return false;
  }
  const refundStatus = String(order.refund_status || '').trim().toUpperCase();
  if (UNRESOLVED_GATEWAY_STATUSES.has(refundStatus)) return true;
  if (order.payment_status === 'refunded' && !refundStatus) return true;
  return false;
}

/**
 * Sync one Cashfree order's live refund status from Cashfree into Supabase `orders`.
 * Preserves completed Manual (GPay/Cash/Bank) refunds unless Cashfree settled `SUCCESS`.
 */
export async function syncCashfreeRefundRow(
  serviceClient: SupabaseClient,
  order: Record<string, any>
): Promise<RefundSyncOutcome> {
  const provider = order.payment_provider || order.payment_method;
  if (provider !== 'cashfree') {
    return {
      ok: true,
      active: true,
      updated: false,
      row: order,
      refunds: [],
      message: 'Live gateway sync applies only to Cashfree orders.',
    };
  }

  const gatewayOrderId = String(order.gateway_order_id || order.order_number || '');
  const cfRefunds = await cashfreeAdapter.getRefunds(gatewayOrderId);
  if (!cfRefunds.active) {
    return {
      ok: false,
      active: false,
      updated: false,
      row: order,
      refunds: [],
      message: cfRefunds.error || 'Cashfree credentials missing.',
      error: cfRefunds.error || 'Cashfree credentials missing.',
    };
  }
  if (!cfRefunds.ok) {
    return {
      ok: false,
      active: true,
      updated: false,
      row: order,
      refunds: [],
      message: cfRefunds.error || 'Cashfree refund lookup failed.',
      error: cfRefunds.error,
    };
  }

  const latest = cfRefunds.refunds[0];
  if (!latest) {
    return {
      ok: true,
      active: true,
      updated: false,
      row: order,
      refunds: [],
      message: 'No refunds found on Cashfree for this order yet.',
    };
  }

  const manualSettled = isManualRefundState({
    refundMethod: order.refund_method,
    refundStatus: order.refund_status,
    refundId: order.refund_id,
  });
  const hasSucceededOnCf = cfRefunds.refunds.some((r) => r.status === 'SUCCESS');
  const hasActiveOrSettledOnCf = cfRefunds.refunds.some(
    (r) => r.status !== 'CANCELLED' && r.status !== 'FAILED'
  );

  // Preserve Manual GPay/Cash/Bank settlements unless Cashfree actually settled SUCCESS
  if (manualSettled && !hasSucceededOnCf) {
    return {
      ok: true,
      active: true,
      updated: false,
      row: order,
      refunds: cfRefunds.refunds,
      message: `Manual refund active (${order.refund_status || 'MANUAL'}). Cashfree latest refund status: ${latest.status}.`,
    };
  }

  const nextPaymentStatus = hasActiveOrSettledOnCf ? 'refunded' : 'paid';
  const detailReason = [latest.statusDescription, latest.arn ? `ARN: ${latest.arn}` : '']
    .filter(Boolean)
    .join(' · ');

  const { data: updatedRow, error: updErr } = await serviceClient
    .from('orders')
    .update({
      payment_status: nextPaymentStatus,
      refund_id: latest.refundId || latest.cfRefundId,
      refund_status: latest.status,
      refund_method: hasActiveOrSettledOnCf ? 'cashfree' : '',
      refund_reference: latest.cfRefundId || latest.arn || latest.refundId,
      refund_amount: latest.amountInr,
      refund_reason: detailReason || order.refund_reason || '',
      refunded_at:
        latest.status === 'SUCCESS'
          ? latest.processedAt || new Date().toISOString()
          : hasActiveOrSettledOnCf
          ? order.refunded_at
          : null,
    })
    .eq('id', order.id)
    .select('*, shipments(*, shipment_events(*))')
    .single();

  if (updErr || !updatedRow) {
    return {
      ok: false,
      active: true,
      updated: false,
      row: order,
      refunds: cfRefunds.refunds,
      message: updErr?.message || 'Failed to update synced refund status.',
      error: updErr?.message || 'Failed to update synced refund status.',
    };
  }

  return {
    ok: true,
    active: true,
    updated: true,
    row: updatedRow,
    refunds: cfRefunds.refunds,
    message: detailReason
      ? `Cashfree status: ${latest.status} — ${detailReason}`
      : `Cashfree refund status synced: ${latest.status}`,
  };
}

/**
 * Automatically sync any in-flight Cashfree refund rows inside a list of fetched order rows.
 * Runs in parallel with safe error isolation so page loads remain fast and resilient.
 */
export async function autoSyncPendingCashfreeRefunds(
  serviceClient: SupabaseClient | null,
  rows: Array<Record<string, any>>
): Promise<Array<Record<string, any>>> {
  if (!serviceClient || rows.length === 0) return rows;

  const targetIndices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (needsAutoRefundSync(rows[i])) {
      targetIndices.push(i);
    }
  }
  if (targetIndices.length === 0) return rows;

  const syncedRows = [...rows];
  await Promise.all(
    targetIndices.map(async (idx) => {
      try {
        const res = await syncCashfreeRefundRow(serviceClient, rows[idx]);
        if (res.ok && res.row) {
          syncedRows[idx] = res.row;
        }
      } catch {
        // Ignore transient gateway network failures during read-through sync
      }
    })
  );

  return syncedRows;
}
