import { NextRequest, NextResponse } from 'next/server';
import {
  findAuthUserByEmail,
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
    const newPassword = String(body.newPassword || '');

    const rateLimited = enforceRateLimit(
      req,
      'otp_reset_password',
      8,
      10 * 60 * 1000,
      `${getClientIp(req)}:${email}`
    );
    if (rateLimited) return rateLimited;

    if (newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        { error: 'New password must be between 6 and 128 characters.' },
        { status: 400 }
      );
    }

    const verified = await verifyEmailOtpChallenge({
      serviceClient,
      email,
      purpose: 'password_reset',
      code: otp,
      challengeToken,
    });

    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error || 'Invalid or expired reset OTP.' },
        { status: verified.status || 400 }
      );
    }

    const user = await findAuthUserByEmail(serviceClient, email);
    if (!user) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    const { error: updErr } = await serviceClient.auth.admin.updateUserById(user.id, {
      password: newPassword,
      email_confirm: true,
    });

    if (updErr) {
      return NextResponse.json({ error: updErr.message || 'Could not reset password.' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: 'Password reset via Email OTP succeeded! You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('POST /api/auth/otp/reset-password error:', err);
    return NextResponse.json({ error: 'Password reset verification failed.' }, { status: 500 });
  }
}
