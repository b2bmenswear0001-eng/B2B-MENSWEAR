import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { CashfreeAdapter } from '@/lib/server/payments/cashfreeAdapter';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { getServerEnv } from '@/lib/server/env';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const cashfreeAdapter = new CashfreeAdapter();

/**
 * Verifies whether the current Supabase bearer session belongs to an active
 * server-authorized administrator. Always returns HTTP 200 `{ isAdmin: false }`
 * for non-admin sessions while never leaking admin details or readiness telemetry
 * to unauthorized users.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok || !auth.user) {
      return NextResponse.json(
        { isAdmin: false },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store, max-age=0' },
        }
      );
    }

    const siteUrl = getSiteUrl();
    const resendFrom = getServerEnv('RESEND_FROM_EMAIL') || 'onboarding@resend.dev';

    return NextResponse.json(
      {
        isAdmin: true,
        email: auth.user.email ?? null,
        readiness: {
          cashfree: cashfreeAdapter.getReadinessDetails(),
          siteUrl,
          httpsSiteUrl: siteUrl.startsWith('https://'),
          webhookUrl: `${siteUrl}/api/webhooks/cashfree`,
          serviceRoleConfigured: Boolean(createServiceRoleClient()),
          resendConfigured: Boolean(getServerEnv('RESEND_API_KEY')),
          resendFromEmail: resendFrom,
        },
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (err) {
    console.error('GET /api/admin/session error:', err);
    return NextResponse.json(
      { isAdmin: false },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  }
}
