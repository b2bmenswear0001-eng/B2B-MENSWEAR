import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getFirstServerEnv } from './env';

export interface ServerSupabaseEnvStatus {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  isPublicConfigured: boolean;
  isServiceRoleConfigured: boolean;
}

export function getServerSupabaseEnv(): ServerSupabaseEnvStatus {
  const supabaseUrl = getFirstServerEnv(['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']);
  const anonKey = getFirstServerEnv(['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY']);
  const serviceRoleKey = getFirstServerEnv([
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SECRET_KEY',
  ]);

  return {
    supabaseUrl,
    anonKey,
    serviceRoleKey,
    isPublicConfigured: Boolean(supabaseUrl && anonKey),
    isServiceRoleConfigured: Boolean(supabaseUrl && serviceRoleKey),
  };
}

const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: 'no-store' });

/**
 * Creates a server-only Supabase client authenticated with SUPABASE_SECRET_KEY
 * or legacy SUPABASE_SERVICE_ROLE_KEY.
 * Returns null if neither key is configured in server environment.
 * NEVER import or call this module from client components.
 */
export function createServiceRoleClient(): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.isServiceRoleConfigured) return null;

  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: noStoreFetch,
    },
  });
}

/**
 * Creates a Supabase client using anon key + caller's Authorization Bearer token
 * for read-only verification and user-scoped checks when needed.
 */
export function createAnonOrUserClient(accessToken?: string): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.isPublicConfigured) return null;

  return createClient(env.supabaseUrl, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: noStoreFetch,
      ...(accessToken
        ? {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        : {}),
    },
  });
}

export function isSchemaMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message && /does not exist|schema cache/i.test(error.message))
  );
}
