import { NextRequest, NextResponse } from 'next/server';
import { evaluateLocalPickupEligibility } from '@/lib/server/shippingService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    let body: { latitude?: unknown; longitude?: unknown } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const lat = body.latitude === null || body.latitude === undefined ? null : Number(body.latitude);
    const lon = body.longitude === null || body.longitude === undefined ? null : Number(body.longitude);

    const result = await evaluateLocalPickupEligibility({
      latitude: Number.isFinite(lat as number) ? lat : null,
      longitude: Number.isFinite(lon as number) ? lon : null,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('POST /api/delivery/check-pickup error:', err);
    return NextResponse.json(
      { error: 'Unable to evaluate in-store self collection eligibility.' },
      { status: 500 }
    );
  }
}
