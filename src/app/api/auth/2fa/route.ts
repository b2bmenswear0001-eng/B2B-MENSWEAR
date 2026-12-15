import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import {
  getGlobal2FAEnforced,
  getUserSecurityState,
  verifyEmailOtpChallenge,
} from '@/lib/server/authOtpService';
import { send2FAStatusChangedEmail } from '@/lib/server/emailService';
import { enforceRateLimit } from '@/lib/server/rateLimit';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Authentication required.' }, { status: 401 });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({ error: 'Server database key is not configured.' }, { status: 503 });
  }

  const [globalRequired, userState] = await Promise.all([
    getGlobal2FAEnforced(serviceClient),
    getUserSecurityState(serviceClient, auth.user.id, auth.user.email || ''),
  ]);

  return NextResponse.json({
    ok: true,
    twoFactorEnabled: userState.twoFactorEnabled,
    twoFactorEnabledAt: userState.twoFactorEnabledAt,
    promptDismissed: userState.promptDismissed,
    globalRequired,
    shouldSuggestPrompt: !globalRequired && !userState.twoFactorEnabled && !userState.promptDismissed,
    email: auth.user.email || '',
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user || !auth.user.email) {
    return NextResponse.json({ error: auth.error || 'Authentication required.' }, { status: 401 });
  }

  const rateLimited = enforceRateLimit(req, 'auth_2fa', 15, 10 * 60 * 1000, auth.user.id);
  if (rateLimited) return rateLimited;

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({ error: 'Server database key is not configured.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || '').trim();
    const userEmail = auth.user.email.trim().toLowerCase();
    const customerName = String(auth.user.user_metadata?.full_name || '').trim() || undefined;

    if (action === 'dismiss_prompt') {
      await serviceClient.from('user_security_settings').upsert(
        {
          user_id: auth.user.id,
          email: userEmail,
          two_factor_prompt_dismissed: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      return NextResponse.json({ ok: true, promptDismissed: true });
    }

    if (action === 'enable') {
      // Require verified enable_2fa Email OTP before turning ON 2F-Verify
      const otpRes = await verifyEmailOtpChallenge({
        serviceClient,
        email: userEmail,
        purpose: 'enable_2fa',
        code: String(body.otp || ''),
        challengeToken: String(body.challengeToken || ''),
      });
      if (!otpRes.ok) {
        return NextResponse.json(
          { error: otpRes.error || 'Please enter the 6-digit Email OTP to turn on 2F-Verify.' },
          { status: otpRes.status || 400 }
        );
      }

      const nowIso = new Date().toISOString();
      await serviceClient.from('user_security_settings').upsert(
        {
          user_id: auth.user.id,
          email: userEmail,
          two_factor_enabled: true,
          two_factor_prompt_dismissed: true,
          two_factor_enabled_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      );

      await send2FAStatusChangedEmail({
        to: userEmail,
        enabled: true,
        customerName,
      }).catch(() => {});

      return NextResponse.json({
        ok: true,
        twoFactorEnabled: true,
        twoFactorEnabledAt: nowIso,
        message: '2F-Verify is now turned ON! Future password logins will require an Email OTP code.',
      });
    }

    if (action === 'disable') {
      const globalRequired = await getGlobal2FAEnforced(serviceClient);
      if (globalRequired) {
        return NextResponse.json(
          { error: '2F-Verify is currently required for all accounts by store policy.' },
          { status: 403 }
        );
      }

      const verified = await verifyEmailOtpChallenge({
        serviceClient,
        email: userEmail,
        purpose: 'disable_2fa',
        code: String(body.otp || ''),
        challengeToken: String(body.challengeToken || ''),
      });
      if (!verified.ok) {
        return NextResponse.json(
          { error: verified.error || 'Please enter the 6-digit Email OTP to disable 2F-Verify.' },
          { status: verified.status || 400 }
        );
      }

      await serviceClient.from('user_security_settings').upsert(
        {
          user_id: auth.user.id,
          email: userEmail,
          two_factor_enabled: false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      await send2FAStatusChangedEmail({
        to: userEmail,
        enabled: false,
        customerName,
      }).catch(() => {});

      return NextResponse.json({
        ok: true,
        twoFactorEnabled: false,
        message: '2F-Verify has been turned OFF. You can re-enable it anytime from Profile & Security.',
      });
    }

    return NextResponse.json({ error: 'Unsupported 2F-Verify action.' }, { status: 400 });
  } catch (err) {
    console.error('POST /api/auth/2fa error:', err);
    return NextResponse.json({ error: 'Failed to update 2F-Verify setting.' }, { status: 500 });
  }
}
