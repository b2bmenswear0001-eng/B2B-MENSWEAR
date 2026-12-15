import { NextRequest, NextResponse } from 'next/server';
import {
  findAuthUserByEmail,
  mintVerifiedSupabaseSession,
  verifyEmailOtpChallenge,
} from '@/lib/server/authOtpService';
import { enforceRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server database key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const otp = String(body.otp || '').trim();
    const challengeToken = String(body.challengeToken || '').trim();

    const rateLimited = enforceRateLimit(
      req,
      'signup_verify',
      10,
      10 * 60 * 1000,
      `${getClientIp(req)}:${email}`
    );
    if (rateLimited) return rateLimited;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json({ error: 'Full name must be 2–80 characters.' }, { status: 400 });
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 6 and 128 characters.' },
        { status: 400 }
      );
    }

    const existing = await findAuthUserByEmail(serviceClient, email);
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please Sign In instead.' },
        { status: 409 }
      );
    }

    const verifiedOtp = await verifyEmailOtpChallenge({
      serviceClient,
      email,
      purpose: 'signup',
      code: otp,
      challengeToken,
    });

    if (!verifiedOtp.ok) {
      return NextResponse.json(
        { error: verifiedOtp.error || 'OTP verification failed.' },
        { status: verifiedOtp.status || 400 }
      );
    }

    const { data: created, error: createErr } = await serviceClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: name,
        phone,
      },
    });

    if (createErr || !created?.user) {
      return NextResponse.json(
        { error: createErr?.message || 'Could not create verified user account.' },
        { status: 400 }
      );
    }

    // Initialize 2F-Verify preference row (default OFF until user turns it on or Admin enables for all users)
    await serviceClient.from('user_security_settings').upsert(
      {
        user_id: created.user.id,
        email,
        two_factor_enabled: false,
        two_factor_prompt_dismissed: false,
      },
      { onConflict: 'user_id' }
    );

    const sessionRes = await mintVerifiedSupabaseSession(serviceClient, email);
    if (!sessionRes.ok || !sessionRes.session) {
      return NextResponse.json({
        ok: true,
        accountCreated: true,
        suggest2FA: true,
        message: 'Email verified and account created! Please sign in with your credentials.',
      });
    }

    return NextResponse.json({
      ok: true,
      accountCreated: true,
      session: sessionRes.session,
      twoFactorEnabled: false,
      suggest2FA: true,
      message: 'Email verified and account created successfully!',
    });
  } catch (err) {
    console.error('POST /api/auth/signup-verify error:', err);
    return NextResponse.json({ error: 'Account verification failed.' }, { status: 500 });
  }
}
