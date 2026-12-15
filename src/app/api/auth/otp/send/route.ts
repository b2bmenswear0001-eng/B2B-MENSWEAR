import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import {
  findAuthUserByEmail,
  getGlobal2FAEnforced,
  getUserSecurityState,
  issueAndSendEmailOtp,
  OtpPurpose,
} from '@/lib/server/authOtpService';
import { enforceRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

const ALLOWED_PURPOSES = new Set<OtpPurpose>([
  'signup',
  'login_otp',
  'enable_2fa',
  'disable_2fa',
  'password_reset',
]);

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
    const purpose = String(body.purpose || '').trim() as OtpPurpose;
    if (!ALLOWED_PURPOSES.has(purpose)) {
      return NextResponse.json({ error: 'Invalid OTP request purpose.' }, { status: 400 });
    }

    let email = String(body.email || '').trim().toLowerCase();
    let customerName = String(body.name || '').trim().slice(0, 80);

    // Enable / disable 2F-Verify requires an authenticated active user session
    if (purpose === 'enable_2fa' || purpose === 'disable_2fa') {
      const auth = await getAuthenticatedUser(req);
      if (!auth.user || !auth.user.email) {
        return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
      }
      email = auth.user.email.trim().toLowerCase();
      customerName =
        String(auth.user.user_metadata?.full_name || customerName || '').trim();
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const rateLimited = enforceRateLimit(
      req,
      `otp_send:${purpose}`,
      6,
      10 * 60 * 1000,
      `${getClientIp(req)}:${email}`
    );
    if (rateLimited) return rateLimited;

    const existingUser = await findAuthUserByEmail(serviceClient, email);

    if (purpose === 'signup') {
      if (existingUser) {
        return NextResponse.json(
          { error: 'An account with this email already exists. Please Sign In instead.' },
          { status: 409 }
        );
      }
    } else if (purpose === 'login_otp' || purpose === 'password_reset') {
      if (!existingUser) {
        return NextResponse.json(
          { error: 'No registered account found for this email address.' },
          { status: 404 }
        );
      }
      customerName =
        String(existingUser.user_metadata?.full_name || customerName || '').trim() || '';

      if (purpose === 'login_otp') {
        const [global2FA, userPrefs] = await Promise.all([
          getGlobal2FAEnforced(serviceClient),
          getUserSecurityState(serviceClient, existingUser.id, email),
        ]);
        if (global2FA || userPrefs.twoFactorEnabled) {
          return NextResponse.json(
            {
              code: 'TWO_FACTOR_REQUIRED',
              error:
                '2F-Verify is enabled on your account. Please sign in with your Password and Email 2F-Verify code.',
            },
            { status: 409 }
          );
        }
      }
    }

    const sent = await issueAndSendEmailOtp({
      serviceClient,
      email,
      purpose,
      customerName: customerName || undefined,
      ipAddress: getClientIp(req),
      metadata: existingUser ? { userId: existingUser.id } : {},
    });

    if (!sent.ok) {
      return NextResponse.json(
        {
          error: sent.error || 'Could not send OTP email.',
          cooldownSeconds: sent.cooldownSeconds,
        },
        { status: sent.status || 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      challengeToken: sent.challengeToken,
      expiresInSeconds: sent.expiresInSeconds,
      cooldownSeconds: sent.cooldownSeconds,
      message: `A 6-digit verification OTP has been sent to ${email}.`,
    });
  } catch (err) {
    console.error('POST /api/auth/otp/send error:', err);
    return NextResponse.json({ error: 'Failed to send verification OTP.' }, { status: 500 });
  }
}
