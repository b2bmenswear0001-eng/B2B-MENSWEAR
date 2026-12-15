import { NextRequest } from 'next/server';
import { User } from '@supabase/supabase-js';
import { getFirstServerEnv } from './env';
import { createAnonOrUserClient, createServiceRoleClient } from './supabaseAdmin';

export function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function parseJwtClaims(token: string): {
  iat?: number;
  amr?: Array<{ method?: string; timestamp?: number }>;
} | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const json = atob(base64 + pad);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export async function getAuthenticatedUser(req: NextRequest): Promise<{
  user: User | null;
  token: string | null;
  error?: string;
}> {
  const token = extractBearerToken(req);
  if (!token) {
    return { user: null, token: null, error: 'Missing Authorization bearer token' };
  }

  const serviceClient = createServiceRoleClient();
  const client = serviceClient || createAnonOrUserClient();
  if (!client) {
    return { user: null, token, error: 'Supabase is not configured on the server' };
  }

  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) {
    return { user: null, token, error: error?.message || 'Invalid or expired session token' };
  }

  // Enforce 2F-Verify server-side against direct Supabase password-grant bypasses
  if (serviceClient) {
    const claims = parseJwtClaims(token);
    const amr = Array.isArray(claims?.amr) ? claims.amr : [];
    const hasVerifiedSecondOrAltFactor = amr.some(
      (entry) => entry?.method === 'otp' || entry?.method === 'oauth' || entry?.method === 'totp'
    );
    const passwordEntry = amr.find((entry) => entry?.method === 'password');

    if (passwordEntry && !hasVerifiedSecondOrAltFactor) {
      const passwordAuthSec = Number(passwordEntry.timestamp || claims?.iat || 0);
      const [{ data: secRow }, { data: siteRow }] = await Promise.all([
        serviceClient
          .from('user_security_settings')
          .select('two_factor_enabled, two_factor_enabled_at')
          .eq('user_id', data.user.id)
          .maybeSingle(),
        serviceClient
          .from('site_settings')
          .select('require_2fa_all_users, require_2fa_enforced_at')
          .eq('singleton_key', 'default')
          .maybeSingle(),
      ]);

      if (secRow?.two_factor_enabled) {
        const enabledAtSec = secRow.two_factor_enabled_at
          ? Math.floor(new Date(secRow.two_factor_enabled_at).getTime() / 1000)
          : 0;
        if (!enabledAtSec || passwordAuthSec >= enabledAtSec) {
          return {
            user: null,
            token,
            error: '2F-Verify Email OTP verification is required for this account.',
          };
        }
      }

      if (siteRow?.require_2fa_all_users) {
        const enforcedAtSec = siteRow.require_2fa_enforced_at
          ? Math.floor(new Date(siteRow.require_2fa_enforced_at).getTime() / 1000)
          : 0;
        if (!enforcedAtSec || passwordAuthSec >= enforcedAtSec) {
          return {
            user: null,
            token,
            error: '2F-Verify Email OTP verification is required by store policy.',
          };
        }
      }
    }
  }

  return { user: data.user, token };
}

/**
 * Verifies admin authorization strictly on the server via verified Supabase Auth JWT
 * checked against `admin_users` table and configured admin email env.
 */
export async function requireAdminUser(req: NextRequest): Promise<{
  ok: boolean;
  user?: User;
  status: number;
  error?: string;
}> {
  const { user, error } = await getAuthenticatedUser(req);
  if (!user) {
    return { ok: false, status: 401, error: error || 'Authentication required' };
  }

  const configuredAdminEmail = getFirstServerEnv(
    ['ADMIN_EMAIL', 'NEXT_PUBLIC_ADMIN_EMAIL'],
    'b2bmenswear0001@gmail.com'
  ).toLowerCase();

  const userEmail = (user.email || '').trim().toLowerCase();
  const isEmailConfirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
  if (!userEmail || !isEmailConfirmed) {
    return { ok: false, status: 403, error: 'Verified administrator email is required' };
  }

  const serviceClient = createServiceRoleClient();

  if (serviceClient) {
    const byIdRes = await serviceClient
      .from('admin_users')
      .select('id, user_id, email, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    const adminRow =
      !byIdRes.error && byIdRes.data
        ? byIdRes.data
        : (
            await serviceClient
              .from('admin_users')
              .select('id, user_id, email, is_active')
              .eq('email', userEmail)
              .maybeSingle()
          ).data;

    if (adminRow) {
      if (!adminRow.is_active) {
        return { ok: false, status: 403, error: 'Admin account is deactivated' };
      }
      // Link user_id automatically on first verified admin request if still null
      if (!adminRow.user_id && (adminRow.email || '').trim().toLowerCase() === userEmail) {
        await serviceClient.from('admin_users').update({ user_id: user.id }).eq('id', adminRow.id);
      }
      return { ok: true, user, status: 200 };
    }
  }

  if (configuredAdminEmail && userEmail === configuredAdminEmail) {
    return { ok: true, user, status: 200 };
  }

  return { ok: false, status: 403, error: 'Administrator privileges required' };
}
