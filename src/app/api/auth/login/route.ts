import { NextRequest, NextResponse } from 'next/server';
import {
  getGlobal2FAEnforced,
  getUserSecurityState,
  issueAndSendEmailOtp,
  maskEmailAddress,
} from '@/lib/server/authOtpService';
import { enforceRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { createAnonOrUserClient, createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const serviceClient = createServiceRoleClient();
  const anonClient = createAnonOrUserClient();
  if (!serviceClient || !anonClient) {
    return NextResponse.json({ error: 'Authentication service is not configured.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      return NextResponse.json({ error: 'Valid email and password are required.' }, { status: 400 });
    }

    const rateLimited = enforceRateLimit(
      req,
      'auth_login',
      10,
      10 * 60 * 1000,
      `${getClientIp(req)}:${email}`
    );
    if (rateLimited) return rateLimited;

    const { data, error } = await anonClient.auth.signInWithPassword({ email, password });
    if (error || !data?.user || !data?.session) {
      return NextResponse.json(
        { error: error?.message || 'Invalid login credentials.' },
        { status: 401 }
      );
    }

    const [global2FA, userPrefs] = await Promise.all([
      getGlobal2FAEnforced(serviceClient),
      getUserSecurityState(serviceClient, data.user.id, email),
    ]);

    const enforce2FA = Boolean(global2FA || userPrefs.twoFactorEnabled);

    if (enforce2FA) {
      // Hold back session until Email 2F-Verify OTP passes
      const customerName = String(data.user.user_metadata?.full_name || '').trim() || undefined;
      const otpRes = await issueAndSendEmailOtp({
        serviceClient,
        email,
        purpose: 'login_2fa',
        customerName,
        ipAddress: getClientIp(req),
        metadata: { userId: data.user.id, global2FA },
      });

      if (!otpRes.ok) {
        return NextResponse.json(
          {
            error: otpRes.error || 'Could not send 2F-Verify verification code.',
            cooldownSeconds: otpRes.cooldownSeconds,
          },
          { status: otpRes.status || 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        requires2FA: true,
        purpose: 'login_2fa',
        challengeToken: otpRes.challengeToken,
        expiresInSeconds: otpRes.expiresInSeconds,
        cooldownSeconds: otpRes.cooldownSeconds,
        maskedEmail: maskEmailAddress(email),
        enforcedGlobally: global2FA,
        message: `Password verified! Enter the 6-digit 2F-Verify code sent to ${maskEmailAddress(email)}.`,
      });
    }

    return NextResponse.json({
      ok: true,
      requires2FA: false,
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      },
      twoFactorEnabled: false,
      suggest2FA: !userPrefs.promptDismissed,
      message: 'Signed in successfully',
    });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json({ error: 'Sign in failed.' }, { status: 500 });
  }
}
