import { NextRequest, NextResponse } from 'next/server';
import { sendNewsletterNotificationEmails } from '@/lib/server/emailService';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { enforceRateLimit } from '@/lib/server/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'newsletter_sub', 5, 10 * 60 * 1000);
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const serviceClient = createServiceRoleClient();
    let dbSaved = false;
    if (serviceClient) {
      const { error: dbErr } = await serviceClient.from('newsletter_subscribers').upsert(
        {
          id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          email,
          coupon_code: '',
          source: 'footer',
          is_active: true,
        },
        { onConflict: 'email', ignoreDuplicates: true }
      );
      if (!dbErr) {
        dbSaved = true;
      }
    }

    const { adminResult, customerResult } = await sendNewsletterNotificationEmails(email);
    if (!adminResult.ok && !customerResult.ok && !dbSaved) {
      return NextResponse.json(
        { error: adminResult.error || 'Subscription email could not be processed.' },
        { status: adminResult.skipped ? 503 : 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: 'Subscribed to B2B MENSWEAR Privilege Club!',
    });
  } catch (err) {
    console.error('POST /api/newsletter error:', err);
    return NextResponse.json({ error: 'Failed to process subscription.' }, { status: 500 });
  }
}
