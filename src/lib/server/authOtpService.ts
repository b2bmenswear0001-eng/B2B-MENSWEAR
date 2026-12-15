import { SupabaseClient, User } from '@supabase/supabase-js';
import { constantTimeEqual, hmacSha256Hex } from '@/lib/server/crypto';
import { getFirstServerEnv } from '@/lib/server/env';
import { createAnonOrUserClient } from '@/lib/server/supabaseAdmin';
import { sendAuthOtpEmail } from '@/lib/server/emailService';

export type OtpPurpose =
  | 'signup'
  | 'login_otp'
  | 'login_2fa'
  | 'enable_2fa'
  | 'disable_2fa'
  | 'password_reset';

const OTP_TTL_SECONDS = 10 * 60;
const OTP_COOLDOWN_SECONDS = 45;
const OTP_MAX_ATTEMPTS = 5;

function getOtpHmacSecret(): string {
  const secret = getFirstServerEnv([
    'OTP_HMAC_SECRET',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'CASHFREE_SECRET_KEY',
  ]);
  if (!secret) {
    throw new Error('OTP_HMAC_SECRET / server secret is not configured.');
  }
  return secret;
}

/** Generate unbiased 6-digit OTP string using Web Crypto CSPRNG. */
export function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / 900000) * 900000;
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return String(100000 + (value % 900000));
}

export function generateChallengeToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashOtpValue(
  challengeToken: string,
  email: string,
  purpose: OtpPurpose,
  code: string
): Promise<string> {
  return hmacSha256Hex(
    getOtpHmacSecret(),
    `otp:${challengeToken}:${email.trim().toLowerCase()}:${purpose}:${code.trim()}`
  );
}

async function hashChallengeToken(challengeToken: string): Promise<string> {
  return hmacSha256Hex(getOtpHmacSecret(), `challenge:${challengeToken}`);
}

export async function findAuthUserByEmail(
  serviceClient: SupabaseClient,
  email: string
): Promise<User | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;

  // Paginate safely so accounts beyond page 1 are always found
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await serviceClient.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => (u.email || '').trim().toLowerCase() === target);
    if (match) return match;
    if (data.users.length < 200) break;
  }

  return null;
}

export async function getGlobal2FAEnforced(serviceClient: SupabaseClient): Promise<boolean> {
  const { data } = await serviceClient
    .from('site_settings')
    .select('require_2fa_all_users')
    .eq('singleton_key', 'default')
    .maybeSingle();
  return Boolean(data?.require_2fa_all_users);
}

export async function getUserSecurityState(
  serviceClient: SupabaseClient,
  userId: string,
  email?: string
): Promise<{
  twoFactorEnabled: boolean;
  promptDismissed: boolean;
  twoFactorEnabledAt: string | null;
}> {
  const { data } = await serviceClient
    .from('user_security_settings')
    .select('two_factor_enabled, two_factor_prompt_dismissed, two_factor_enabled_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (!data) {
    // Ensure baseline row exists cleanly
    await serviceClient
      .from('user_security_settings')
      .upsert(
        {
          user_id: userId,
          email: (email || '').trim().toLowerCase(),
          two_factor_enabled: false,
          two_factor_prompt_dismissed: false,
        },
        { onConflict: 'user_id', ignoreDuplicates: true }
      )
      .then(() => {});
    return {
      twoFactorEnabled: false,
      promptDismissed: false,
      twoFactorEnabledAt: null,
    };
  }

  return {
    twoFactorEnabled: Boolean(data.two_factor_enabled),
    promptDismissed: Boolean(data.two_factor_prompt_dismissed),
    twoFactorEnabledAt: data.two_factor_enabled_at ?? null,
  };
}

export async function issueAndSendEmailOtp(params: {
  serviceClient: SupabaseClient;
  email: string;
  purpose: OtpPurpose;
  customerName?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  challengeToken?: string;
  expiresInSeconds?: number;
  cooldownSeconds?: number;
  status?: number;
  error?: string;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const now = new Date();
  const cooldownCutoff = new Date(now.getTime() - OTP_COOLDOWN_SECONDS * 1000).toISOString();

  // Check active cooldown for recent unconsumed OTPs on same email+purpose
  const { data: recentRow } = await params.serviceClient
    .from('auth_email_otps')
    .select('id, created_at')
    .ilike('email', cleanEmail)
    .eq('purpose', params.purpose)
    .is('consumed_at', null)
    .gte('created_at', cooldownCutoff)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentRow) {
    const elapsedSec = Math.floor((now.getTime() - new Date(recentRow.created_at).getTime()) / 1000);
    const waitSec = Math.max(1, OTP_COOLDOWN_SECONDS - elapsedSec);
    return {
      ok: false,
      status: 429,
      cooldownSeconds: waitSec,
      error: `Please wait ${waitSec} seconds before requesting another OTP email.`,
    };
  }

  // Invalidate any prior unconsumed OTPs for this email+purpose
  await params.serviceClient
    .from('auth_email_otps')
    .update({ consumed_at: now.toISOString() })
    .ilike('email', cleanEmail)
    .eq('purpose', params.purpose)
    .is('consumed_at', null);

  const code = generateSixDigitOtp();
  const challengeToken = generateChallengeToken();
  const [codeHash, challengeHash] = await Promise.all([
    hashOtpValue(challengeToken, cleanEmail, params.purpose, code),
    hashChallengeToken(challengeToken),
  ]);

  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000).toISOString();

  const { data: inserted, error: insErr } = await params.serviceClient
    .from('auth_email_otps')
    .insert({
      email: cleanEmail,
      purpose: params.purpose,
      code_hash: codeHash,
      challenge_token_hash: challengeHash,
      metadata: params.metadata || {},
      attempts: 0,
      max_attempts: OTP_MAX_ATTEMPTS,
      expires_at: expiresAt,
      ip_address: params.ipAddress || '',
    })
    .select('id')
    .single();

  if (insErr || !inserted) {
    console.error('auth_email_otps insert error:', insErr);
    return { ok: false, status: 500, error: 'Could not generate OTP verification challenge.' };
  }

  const emailRes = await sendAuthOtpEmail({
    to: cleanEmail,
    code,
    purpose: params.purpose,
    customerName: params.customerName,
    expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
  });

  if (!emailRes.ok) {
    // Clean up failed challenge so cooldown does not block retry after fixing email config
    await params.serviceClient.from('auth_email_otps').delete().eq('id', inserted.id);
    return {
      ok: false,
      status: emailRes.skipped || emailRes.sandboxBlocked ? 503 : 502,
      error: emailRes.error || 'Could not deliver OTP verification email via Resend.',
    };
  }

  return {
    ok: true,
    challengeToken,
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
  };
}

export async function verifyEmailOtpChallenge(params: {
  serviceClient: SupabaseClient;
  email: string;
  purpose: OtpPurpose;
  code: string;
  challengeToken: string;
}): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  metadata?: Record<string, any>;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanCode = params.code.replace(/\s+/g, '').trim();
  const cleanToken = params.challengeToken.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, status: 400, error: 'Please enter the valid 6-digit OTP code.' };
  }
  if (!cleanToken) {
    return { ok: false, status: 400, error: 'OTP session expired. Please request a new code.' };
  }

  const challengeHash = await hashChallengeToken(cleanToken);
  const { data: row, error } = await params.serviceClient
    .from('auth_email_otps')
    .select('*')
    .eq('challenge_token_hash', challengeHash)
    .eq('purpose', params.purpose)
    .ilike('email', cleanEmail)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, status: 400, error: 'Invalid OTP session. Please request a new code.' };
  }

  if (row.consumed_at) {
    return { ok: false, status: 400, error: 'This OTP code has already been used. Request a new code.' };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 400, error: 'OTP code expired (valid for 10 minutes). Request a new one.' };
  }

  if (Number(row.attempts) >= Number(row.max_attempts || OTP_MAX_ATTEMPTS)) {
    return {
      ok: false,
      status: 429,
      error: 'Too many invalid OTP attempts. Please request a fresh verification code.',
    };
  }

  const expectedHash = await hashOtpValue(cleanToken, cleanEmail, params.purpose, cleanCode);
  if (!constantTimeEqual(expectedHash, String(row.code_hash))) {
    const nextAttempts = Number(row.attempts) + 1;
    await params.serviceClient
      .from('auth_email_otps')
      .update({
        attempts: nextAttempts,
        ...(nextAttempts >= Number(row.max_attempts || OTP_MAX_ATTEMPTS)
          ? { consumed_at: new Date().toISOString() }
          : {}),
      })
      .eq('id', row.id);

    const remaining = Math.max(0, Number(row.max_attempts || OTP_MAX_ATTEMPTS) - nextAttempts);
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many incorrect OTP attempts. Please request a new OTP code.',
    };
  }

  // Consume atomically (guarded by consumed_at IS NULL)
  const { data: consumed, error: consumeErr } = await params.serviceClient
    .from('auth_email_otps')
    .update({ consumed_at: new Date().toISOString() })
    .eq('id', row.id)
    .is('consumed_at', null)
    .select('id')
    .maybeSingle();

  if (consumeErr || !consumed) {
    return { ok: false, status: 400, error: 'This OTP code was already used. Please request a new one.' };
  }

  return {
    ok: true,
    metadata: (row.metadata as Record<string, any>) || {},
  };
}

/** Mint a genuine Supabase Auth session for an already-OTP-verified user email. */
export async function mintVerifiedSupabaseSession(
  serviceClient: SupabaseClient,
  email: string
): Promise<{
  ok: boolean;
  session?: { access_token: string; refresh_token: string };
  user?: User;
  error?: string;
}> {
  const { data: linkData, error: linkErr } = await serviceClient.auth.admin.generateLink({
    type: 'magiclink',
    email: email.trim().toLowerCase(),
  });

  const tokenHash = linkData?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    return {
      ok: false,
      error: linkErr?.message || 'Could not issue verified authentication session.',
    };
  }

  const anonClient = createAnonOrUserClient();
  if (!anonClient) {
    return { ok: false, error: 'Supabase public credentials missing.' };
  }

  const { data: sessData, error: sessErr } = await anonClient.auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  });

  if (sessErr || !sessData?.session?.access_token || !sessData?.session?.refresh_token) {
    return {
      ok: false,
      error: sessErr?.message || 'Failed to verify one-time login session.',
    };
  }

  return {
    ok: true,
    session: {
      access_token: sessData.session.access_token,
      refresh_token: sessData.session.refresh_token,
    },
    user: sessData.user ?? undefined,
  };
}

export function maskEmailAddress(email: string): string {
  const parts = email.trim().split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
