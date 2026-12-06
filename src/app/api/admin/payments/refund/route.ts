import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { paymentService } from '@/lib/server/payments/paymentService';
import { CashfreeAdapter } from '@/lib/server/payments/cashfreeAdapter';
import { GatewayProviderName } from '@/lib/server/payments/types';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import { sendRefundProcessedEmail } from '@/lib/server/emailService';
import { isManualRefundState } from '@/lib/orderStatus';
import { syncCashfreeRefundRow } from '@/lib/server/payments/refundSyncService';

export const dynamic = 'force-dynamic';

const cashfreeAdapter = new CashfreeAdapter();

/**
 * Query Cashfree's real refund status for an order and sync it to Supabase.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server service role key is not configured.' },
      { status: 503 }
    );
  }

  const orderId = req.nextUrl.searchParams.get('orderId')?.trim() || '';
  if (!orderId) {
    return NextResponse.json({ error: 'orderId query parameter is required.' }, { status: 400 });
  }

  const { data: order, error: orderErr } = await serviceClient
    .from('orders')
    .select('*, shipments(*, shipment_events(*))')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  const syncResult = await syncCashfreeRefundRow(serviceClient, order);
  if (!syncResult.active) {
    return NextResponse.json({ ok: false, error: syncResult.error }, { status: 503 });
  }
  if (!syncResult.ok) {
    return NextResponse.json({ ok: false, error: syncResult.error }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    order: orderFromRow(syncResult.row),
    refunds: syncResult.refunds,
    message: syncResult.message,
  });
}

/**
 * Stop / Cancel an active ONHOLD / PENDING Cashfree refund request on Cashfree API.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server service role key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const remarks = String(body.remarks || 'Admin stopped Cashfree refund request').trim();

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }

    const { data: order, error: orderErr } = await serviceClient
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const provider = order.payment_provider || order.payment_method;
    if (provider !== 'cashfree') {
      return NextResponse.json({ error: 'Only Cashfree orders support stopping gateway refunds.' }, { status: 400 });
    }

    const gatewayOrderId = order.gateway_order_id || order.order_number;
    const refundsRes = await cashfreeAdapter.getRefunds(gatewayOrderId);
    if (!refundsRes.ok) {
      return NextResponse.json({ ok: false, error: refundsRes.error || 'Could not inspect Cashfree refunds.' }, { status: 400 });
    }

    const cancellable = refundsRes.refunds.filter(
      (r) => r.status !== 'CANCELLED' && r.status !== 'SUCCESS'
    );

    if (cancellable.length === 0) {
      const alreadySucceeded = refundsRes.refunds.some((r) => r.status === 'SUCCESS');
      if (alreadySucceeded) {
        return NextResponse.json(
          { ok: false, error: 'Cashfree refund has already settled (SUCCESS) and cannot be stopped.' },
          { status: 409 }
        );
      }

      const alreadyManual = isManualRefundState({
        refundMethod: order.refund_method,
        refundStatus: order.refund_status,
        refundId: order.refund_id,
      });
      // Already cancelled on Cashfree — sync DB state cleanly without erasing completed manual refunds
      const { data: syncedRow } = alreadyManual
        ? { data: order }
        : await serviceClient
            .from('orders')
            .update({
              payment_status: 'paid',
              refund_status: 'CANCELLED',
              refund_method: '',
              refund_reason: remarks,
            })
            .eq('id', order.id)
            .select('*, shipments(*, shipment_events(*))')
            .single();

      return NextResponse.json({
        ok: true,
        cancelledOnGateway: true,
        order: orderFromRow(syncedRow || order),
        message: 'No active pending/on-hold Cashfree refunds remain; order ready for manual or new refund.',
      });
    }

    const results = [];
    for (const r of cancellable) {
      const cancelRes = await cashfreeAdapter.cancelRefund(gatewayOrderId, r.refundId, remarks);
      results.push({ refundId: r.refundId, ...cancelRes });
    }

    const allCancelled = results.every((r) => r.ok && r.cancelledOnGateway);
    const firstErr = results.find((r) => !r.ok)?.error;

    await serviceClient.from('payment_transactions').insert({
      order_id: order.id,
      provider: 'cashfree',
      provider_order_id: gatewayOrderId,
      provider_payment_id: cancellable[0]?.refundId || null,
      event_type: 'admin_cancel_gateway_refund',
      amount: cancellable[0]?.amountInr || Number(order.total),
      currency: 'INR',
      status: allCancelled ? 'cancelled' : String(order.refund_status || 'pending').toLowerCase(),
      payload_summary: { results, remarks },
    });

    if (!allCancelled) {
      return NextResponse.json(
        {
          ok: false,
          cancelledOnGateway: false,
          error:
            firstErr ||
            'Cashfree API declined stopping this refund automatically. You can still proceed with a Manual GPay/Cash Refund and verify in Cashfree Dashboard.',
        },
        { status: 400 }
      );
    }

    const alreadyManual = isManualRefundState({
      refundMethod: order.refund_method,
      refundStatus: order.refund_status,
      refundId: order.refund_id,
    });
    const { data: updatedRow } = alreadyManual
      ? await serviceClient
          .from('orders')
          .update({
            refund_reason: [order.refund_reason, 'Cashfree gateway hold cancelled (CANCELLED)']
              .filter(Boolean)
              .join(' · '),
          })
          .eq('id', order.id)
          .select('*, shipments(*, shipment_events(*))')
          .single()
      : await serviceClient
          .from('orders')
          .update({
            payment_status: 'paid',
            refund_status: 'CANCELLED',
            refund_method: '',
            refund_reason: `${remarks} (Cashfree status: CANCELLED)`,
          })
          .eq('id', order.id)
          .select('*, shipments(*, shipment_events(*))')
          .single();

    return NextResponse.json({
      ok: true,
      cancelledOnGateway: true,
      order: orderFromRow(updatedRow || order),
      message: 'Cashfree refund cancelled successfully! You can now settle via Manual GPay/Cash or re-issue via Cashfree.',
    });
  } catch (err) {
    console.error('PUT /api/admin/payments/refund error:', err);
    return NextResponse.json({ error: 'Failed to cancel Cashfree refund.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server service role key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const rawMode = String(body.mode || 'gateway').trim().toLowerCase();
    const referenceText = String(body.reference || '').trim().slice(0, 120);
    const reasonText = String(body.reason || 'Returned garment verified - refund approved').trim();
    const stopCashfreeRefund = body.stopCashfreeRefund !== false;
    const confirmWithoutReceipt = Boolean(body.confirmWithoutReceipt);

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
    }

    const { data: order, error: orderErr } = await serviceClient
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    // Require physical return receipt at store before refunding a return request (unless explicitly confirmed)
    if (
      order.return_status &&
      ['Requested', 'Approved', 'In Transit', 'Dropoff Scheduled'].includes(order.return_status) &&
      !confirmWithoutReceipt
    ) {
      return NextResponse.json(
        {
          error:
            'Returned garment has not been marked "Received at Store" yet. Mark it received after inspection before approving refund.',
        },
        { status: 400 }
      );
    }

    const refundAmount = body.amountInr != null ? Number(body.amountInr) : Number(order.total);
    if (!Number.isFinite(refundAmount) || refundAmount <= 0 || refundAmount > Number(order.total)) {
      return NextResponse.json(
        { error: `Refund amount must be between ₹1 and ₹${order.total}.` },
        { status: 400 }
      );
    }

    const nextOrderStatus =
      order.order_status === 'Returned' ||
      order.order_status === 'Delivered' ||
      order.order_status === 'Cancelled'
        ? order.order_status
        : 'Cancelled';

    const provider = (order.payment_provider ||
      (order.payment_method === 'cashfree' || order.payment_method === 'razorpay'
        ? order.payment_method
        : body.provider)) as GatewayProviderName | undefined;

    const isOfflineOrder = !provider || !['razorpay', 'cashfree'].includes(provider);
    const isManualMode =
      rawMode === 'manual' ||
      rawMode === 'manual_gpay' ||
      rawMode === 'manual_cash' ||
      rawMode === 'manual_bank' ||
      isOfflineOrder;

    // 1. Manual Refund Path (GPay / UPI, Cash, or Bank Transfer) — synced with Cashfree
    if (isManualMode) {
      const resolvedManualMethod: 'manual_gpay' | 'manual_cash' | 'manual_bank' =
        rawMode === 'manual_cash'
          ? 'manual_cash'
          : rawMode === 'manual_bank'
          ? 'manual_bank'
          : 'manual_gpay';

      const statusBadge =
        resolvedManualMethod === 'manual_cash'
          ? 'MANUAL_CASH'
          : resolvedManualMethod === 'manual_bank'
          ? 'MANUAL_BANK'
          : 'MANUAL_GPAY';

      const canManualRefund =
        order.payment_status === 'paid' ||
        order.payment_status === 'refunded' ||
        (['cod', 'whatsapp', 'upi'].includes(order.payment_method) &&
          (order.order_status === 'Returned' ||
            order.order_status === 'Cancelled' ||
            order.order_status === 'Delivered'));

      if (!canManualRefund) {
        return NextResponse.json(
          {
            error:
              'Manual refund is allowed for paid orders, ONHOLD settlements, or Returned/Delivered/Cancelled COD orders.',
          },
          { status: 400 }
        );
      }

      let cashfreeStopped: boolean | null = null;
      let cashfreeCancelMessage = '';
      const gatewayOrderId = order.gateway_order_id || order.order_number;

      // Check live Cashfree status BEFORE paying manually so we never double-refund, and attempt to stop pending/onhold refunds
      if (provider === 'cashfree') {
        const cfCheck = await cashfreeAdapter.getRefunds(gatewayOrderId);
        if (cfCheck.ok && cfCheck.refunds.length > 0) {
          const settledSuccess = cfCheck.refunds.find((r) => r.status === 'SUCCESS');
          if (settledSuccess) {
            await serviceClient
              .from('orders')
              .update({
                payment_status: 'refunded',
                refund_id: settledSuccess.refundId || settledSuccess.cfRefundId,
                refund_status: 'SUCCESS',
                refund_method: 'cashfree',
                refund_reference: settledSuccess.arn || settledSuccess.cfRefundId,
                refund_amount: settledSuccess.amountInr,
                refunded_at: settledSuccess.processedAt || new Date().toISOString(),
              })
              .eq('id', order.id);

            return NextResponse.json(
              {
                error:
                  'Cashfree ALREADY settled this refund (SUCCESS). Manual refund blocked to prevent double payout.',
              },
              { status: 409 }
            );
          }

          const activeHolds = cfCheck.refunds.filter(
            (r) => r.status !== 'CANCELLED' && r.status !== 'SUCCESS'
          );

          if (activeHolds.length > 0 && stopCashfreeRefund) {
            const stopOutcomes = [];
            for (const holdRef of activeHolds) {
              const cancelRes = await cashfreeAdapter.cancelRefund(
                gatewayOrderId,
                holdRef.refundId,
                `Stopped by admin in favor of ${statusBadge}: ${reasonText}`
              );
              stopOutcomes.push(cancelRes);
            }
            cashfreeStopped = stopOutcomes.every((s) => s.ok && s.cancelledOnGateway);
            cashfreeCancelMessage = cashfreeStopped
              ? 'Active Cashfree refund was cancelled on Cashfree API cleanly.'
              : stopOutcomes.find((s) => !s.ok)?.error ||
                'Cashfree API could not cancel the held refund automatically; check Cashfree Dashboard.';

            await serviceClient.from('payment_transactions').insert({
              order_id: order.id,
              provider: 'cashfree',
              provider_order_id: gatewayOrderId,
              provider_payment_id: activeHolds[0]?.refundId || null,
              event_type: 'admin_cancel_gateway_refund',
              amount: activeHolds[0]?.amountInr || refundAmount,
              currency: 'INR',
              status: cashfreeStopped ? 'cancelled' : 'pending',
              payload_summary: { cashfreeStopped, cashfreeCancelMessage, stopOutcomes },
            });
          }
        }
      }

      const prefix =
        resolvedManualMethod === 'manual_cash'
          ? 'CASH'
          : resolvedManualMethod === 'manual_bank'
          ? 'BANK'
          : 'GPAY';
      const manualRefundId = `MAN-${prefix}-${order.order_number}-${Date.now().toString().slice(-5)}`;
      const finalReason = [
        referenceText ? `Ref: ${referenceText}` : '',
        reasonText,
        cashfreeCancelMessage ? `[Cashfree Sync: ${cashfreeCancelMessage}]` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      await serviceClient.from('payment_transactions').insert({
        order_id: order.id,
        provider: isOfflineOrder ? 'cashfree' : provider!,
        provider_order_id: gatewayOrderId,
        provider_payment_id: referenceText || manualRefundId,
        event_type: 'admin_manual_refund',
        amount: refundAmount,
        currency: 'INR',
        status: 'refunded',
        payload_summary: {
          refundId: manualRefundId,
          method: resolvedManualMethod,
          reference: referenceText || null,
          cashfreeStopped,
          cashfreeCancelMessage: cashfreeCancelMessage || null,
          reason: reasonText,
        },
      });

      const { data: updatedRow } = await serviceClient
        .from('orders')
        .update({
          payment_status: 'refunded',
          order_status: nextOrderStatus,
          refund_id: manualRefundId,
          refund_status: statusBadge,
          refund_method: resolvedManualMethod,
          refund_reference: referenceText || manualRefundId,
          refund_amount: refundAmount,
          refund_reason: finalReason,
          refunded_at: new Date().toISOString(),
        })
        .eq('id', order.id)
        .select('*, shipments(*, shipment_events(*))')
        .single();

      const updatedOrder = orderFromRow(updatedRow || order);
      await sendRefundProcessedEmail(updatedOrder, refundAmount, statusBadge, finalReason).catch(
        () => {}
      );

      const methodLabel =
        resolvedManualMethod === 'manual_cash'
          ? 'Manual Cash'
          : resolvedManualMethod === 'manual_bank'
          ? 'Manual Bank'
          : 'Manual GPay / UPI';

      return NextResponse.json({
        ok: true,
        active: true,
        provider: order.payment_method,
        refundId: manualRefundId,
        status: statusBadge,
        refundMethod: resolvedManualMethod,
        cashfreeStopped,
        cashfreeCancelMessage,
        order: updatedOrder,
        message: cashfreeStopped === true
          ? `${methodLabel} refund of ₹${refundAmount.toLocaleString('en-IN')} recorded and pending Cashfree refund cancelled!`
          : cashfreeStopped === false
          ? `${methodLabel} refund recorded. Note: ${cashfreeCancelMessage}`
          : `${methodLabel} refund of ₹${refundAmount.toLocaleString('en-IN')} recorded & synced.`,
      });
    }

    // 2. Gateway Refund Path (Cashfree / Razorpay)
    const canRetryRefund =
      order.payment_status === 'paid' ||
      (order.payment_status === 'refunded' &&
        ['CANCELLED', 'FAILED'].includes(String(order.refund_status || '').toUpperCase()));

    if (!canRetryRefund) {
      return NextResponse.json(
        { error: 'Only paid orders (or cancelled/failed refund retries) can be refunded via gateway.' },
        { status: 400 }
      );
    }

    const gatewayOrderId = order.gateway_order_id || order.order_number;

    if (provider === 'cashfree') {
      const existingCheck = await cashfreeAdapter.getRefunds(gatewayOrderId);
      if (existingCheck.ok && existingCheck.refunds.length > 0) {
        const activeRefunds = existingCheck.refunds.filter((r) => r.status !== 'CANCELLED');
        const alreadyRequested = activeRefunds.reduce((sum, r) => sum + r.amountInr, 0);
        const latest = activeRefunds[0];

        if (latest && alreadyRequested + refundAmount > Number(order.total) + 0.01) {
          const detailText = [latest.statusDescription, reasonText].filter(Boolean).join(' · ');
          const { data: syncedRow } = await serviceClient
            .from('orders')
            .update({
              payment_status: 'refunded',
              order_status: nextOrderStatus,
              refund_id: latest.refundId || latest.cfRefundId,
              refund_status: latest.status,
              refund_method: 'cashfree',
              refund_reference: latest.cfRefundId || latest.arn || latest.refundId,
              refund_amount: alreadyRequested,
              refund_reason: detailText,
              refunded_at:
                latest.status === 'SUCCESS' ? latest.processedAt || new Date().toISOString() : null,
            })
            .eq('id', order.id)
            .select('*, shipments(*, shipment_events(*))')
            .single();

          return NextResponse.json({
            ok: true,
            active: true,
            syncedExisting: true,
            provider: 'cashfree',
            refundId: latest.refundId,
            gatewayRefundId: latest.cfRefundId,
            status: latest.status,
            statusDescription: latest.statusDescription,
            order: orderFromRow(syncedRow || order),
            message:
              latest.status === 'ONHOLD'
                ? `Refund already exists on Cashfree (${latest.status}): ${latest.statusDescription || 'Awaiting Cashfree account balance settlement.'}`
                : `Refund already synced from Cashfree (${latest.status}).`,
          });
        }
      }
    }

    const refundId = `ref_${order.order_number.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}`;
    const refundResult = await paymentService.refundPayment(provider!, {
      gatewayOrderId,
      gatewayPaymentId: order.payment_id || '',
      amountInr: refundAmount,
      refundId,
      reason: reasonText,
      refundSpeed: 'STANDARD',
    });

    if (!refundResult.active) {
      return NextResponse.json(refundResult, { status: 503 });
    }
    if (!refundResult.ok) {
      return NextResponse.json(refundResult, { status: 400 });
    }

    const gwStatus = String(refundResult.status || 'PENDING').toUpperCase();
    const combinedDetail = [refundResult.statusDescription, reasonText].filter(Boolean).join(' · ');

    await serviceClient.from('payment_transactions').insert({
      order_id: order.id,
      provider: provider!,
      provider_order_id: gatewayOrderId,
      provider_payment_id: refundResult.refundId || refundId,
      event_type: 'admin_refund',
      amount: refundAmount,
      currency: 'INR',
      status: 'refunded',
      payload_summary: {
        refundId: refundResult.refundId,
        gatewayRefundId: refundResult.gatewayRefundId || null,
        refundStatus: gwStatus,
        statusDescription: refundResult.statusDescription || null,
        reason: reasonText,
      },
    });

    const { data: updatedRow } = await serviceClient
      .from('orders')
      .update({
        payment_status: 'refunded',
        order_status: nextOrderStatus,
        refund_id: refundResult.refundId || refundId,
        refund_status: gwStatus,
        refund_method: provider!,
        refund_reference: refundResult.gatewayRefundId || refundResult.arn || refundResult.refundId || refundId,
        refund_amount: refundAmount,
        refund_reason: combinedDetail,
        refunded_at: gwStatus === 'SUCCESS' ? new Date().toISOString() : null,
      })
      .eq('id', order.id)
      .select('*, shipments(*, shipment_events(*))')
      .single();

    const updatedOrder = orderFromRow(updatedRow || order);
    await sendRefundProcessedEmail(updatedOrder, refundAmount, gwStatus, combinedDetail).catch(
      () => {}
    );

    const message =
      gwStatus === 'ONHOLD'
        ? `Cashfree accepted refund ${refundResult.refundId} (Status: ONHOLD — ${refundResult.statusDescription || 'insufficient account balance'}). You can stop Cashfree refund & settle via Manual GPay/Cash if needed.`
        : gwStatus === 'SUCCESS'
        ? `Refund ${refundResult.refundId} completed successfully!`
        : `Refund ${refundResult.refundId} initiated (Status: ${gwStatus}).`;

    return NextResponse.json({
      ...refundResult,
      status: gwStatus,
      order: updatedOrder,
      message,
    });
  } catch (err) {
    console.error('POST /api/admin/payments/refund error:', err);
    return NextResponse.json({ error: 'Failed to process refund.' }, { status: 500 });
  }
}
