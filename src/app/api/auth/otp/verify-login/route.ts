import { NextRequest, NextResponse } from 'next/server';
import {
  findAuthUserByEmail,
  getGlobal2FAEnforced,
  getUserSecurityState,
  mintVerifiedSupabaseSession,
  OtpPurpose,
  verifyEmailOtpChallenge,
} from '@/lib/server/authOtpService';
import { enforceRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({ error: 'Server database key is not configured.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const otp = String(body.otp || '').trim();
    const challengeToken = String(body.challengeToken || '').trim();
    const rawPurpose = String(body.purpose || 'login_2fa').trim();
    const purpose: OtpPurpose = rawPurpose === 'login_otp' ? 'login_otp' : 'login_2fa';

    const rateLimited = enforceRateLimit(
      req,
      `otp_verify_login:${purpose}`,
      10,
      10 * 60 * 1000,
      `${getClientIp(req)}:${email}`
    );
    if (rateLimited) return rateLimited;

    const verified = await verifyEmailOtpChallenge({
      serviceClient,
      email,
      purpose,
      code: otp,
      challengeToken,
    });

    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error || 'Invalid or expired verification code.' },
        { status: verified.status || 400 }
      );
    }

    const user = await findAuthUserByEmail(serviceClient, email);
    if (!user) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    // Confirm user email if not yet confirmed in Supabase Auth
    if (!user.email_confirmed_at) {
      await serviceClient.auth.admin.updateUserById(user.id, { email_confirm: true });
    }

    const [global2FA, userPrefs] = await Promise.all([
      getGlobal2FAEnforced(serviceClient),
      getUserSecurityState(serviceClient, user.id, email),
    ]);

    if (purpose === 'login_otp' && (global2FA || userPrefs.twoFactorEnabled)) {
      return NextResponse.json(
        { error: '2F-Verify is enabled on this account; please sign in using Password + 2F-Verify.' },
        { status: 403 }
      );
    }

    const sessionRes = await mintVerifiedSupabaseSession(serviceClient, email);
    if (!sessionRes.ok || !sessionRes.session) {
      return NextResponse.json(
        { error: sessionRes.error || 'Could not establish authenticated session.' },
        { status: 500 }
      );
    }

    await serviceClient
      .from('user_security_settings')
      .upsert(
        {
          user_id: user.id,
          email,
          last_otp_login_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    return NextResponse.json({
      ok: true,
      session: sessionRes.session,
      twoFactorEnabled: Boolean(userPrefs.twoFactorEnabled),
      global2FAEnforced: global2FA,
      suggest2FA: !global2FA && !userPrefs.twoFactorEnabled && !userPrefs.promptDismissed,
      message:
        purpose === 'login_2fa'
          ? '2F-Verify passed! Signed in securely.'
          : 'Email OTP verified! Signed in successfully.',
    });
  } catch (err) {
    console.error('POST /api/auth/otp/verify-login error:', err);
    return NextResponse.json({ error: 'OTP login verification failed.' }, { status: 500 });
  }
}
