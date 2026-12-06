import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import {
  createAnonOrUserClient,
  createServiceRoleClient,
  isSchemaMissingError,
} from '@/lib/server/supabaseAdmin';
import { orderFromRow } from '@/lib/supabaseMappers';
import {
  autoSyncPendingCashfreeRefunds,
  needsAutoRefundSync,
  syncCashfreeRefundRow,
} from '@/lib/server/payments/refundSyncService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user || !auth.token) {
    return NextResponse.json(
      { error: auth.error || 'Authentication required to view orders.' },
      { status: 401 }
    );
  }

  const serviceClient = createServiceRoleClient();
  const userClient = createAnonOrUserClient(auth.token);
  const client = serviceClient || userClient;

  if (!client) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get('orderId');

  // If requesting a specific order, strictly verify ownership
  if (orderId) {
    const { data: orderRow, error } = await client
      .from('orders')
      .select('*, shipments(*, shipment_events(*))')
      .eq('id', orderId)
      .maybeSingle();

    if (error) {
      if (isSchemaMissingError(error)) {
        const fallback = await client.from('orders').select('*').eq('id', orderId).maybeSingle();
        if (fallback.data && fallback.data.user_id && fallback.data.user_id !== auth.user.id) {
          return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
        }
        if (!fallback.data) {
          return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
        }
        return NextResponse.json({ order: orderFromRow(fallback.data) });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!orderRow) {
      return NextResponse.json({ error: 'Order not found or access denied.' }, { status: 404 });
    }

    const belongsToUser =
      (orderRow.user_id && orderRow.user_id === auth.user.id) ||
      (!orderRow.user_id &&
        auth.user.email &&
        orderRow.customer?.email?.toLowerCase() === auth.user.email.toLowerCase());

    if (!belongsToUser) {
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }

    let finalRow = orderRow;
    if (serviceClient && needsAutoRefundSync(orderRow)) {
      const synced = await syncCashfreeRefundRow(serviceClient, orderRow).catch(() => null);
      if (synced?.ok && synced.row) finalRow = synced.row;
    }

    return NextResponse.json({ order: orderFromRow(finalRow) });
  }

  // List strictly authenticated customer's own orders
  let { data, error } = await client
    .from('orders')
    .select('*, shipments(*, shipment_events(*))')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false });

  if (error && isSchemaMissingError(error)) {
    // Graceful fallback before migrations are applied: filter safely by auth user email
    const fb = await client
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    data = (fb.data || []).filter(
      (r: any) =>
        (r.user_id && r.user_id === auth.user!.id) ||
        (auth.user?.email && r.customer?.email?.toLowerCase() === auth.user.email.toLowerCase())
    );
    error = null;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const syncedRows = await autoSyncPendingCashfreeRefunds(serviceClient, data || []);

  return NextResponse.json({
    orders: syncedRows.map(orderFromRow),
  });
}
