import { NextResponse } from 'next/server';
import { paymentService } from '@/lib/server/payments/paymentService';

export const dynamic = 'force-dynamic';

export async function GET() {
  const statuses = paymentService.getAllStatuses();
  // Never expose server secret key names to public anonymous visitors
  const sanitize = <T extends { active: boolean; environment?: string; message: string; publicConfig: Record<string, unknown> }>(
    s: T
  ) => ({
    ...s,
    missingKeys: [] as string[],
  });

  return NextResponse.json({
    providers: {
      razorpay: sanitize(statuses.razorpay),
      cashfree: sanitize(statuses.cashfree),
    },
    anyLiveGatewayActive: statuses.razorpay.active || statuses.cashfree.active,
  });
}
