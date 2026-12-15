-- =====================================================================
-- MIGRATION: Email OTP Verification & Optional/Enforceable 2F-Verify
-- Adds:
--   1. public.auth_email_otps (server-only hashed 6-digit OTP challenges)
--   2. public.user_security_settings (per-user 2F-Verify preference & prompt state)
--   3. public.site_settings.require_2fa_all_users (admin rollout toggle, default false)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.auth_email_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  purpose text NOT NULL CHECK (
    purpose IN ('signup', 'login_otp', 'login_2fa', 'enable_2fa', 'disable_2fa', 'password_reset')
  ),
  code_hash text NOT NULL,
  challenge_token_hash text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  ip_address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_email_otps_lookup
  ON public.auth_email_otps (lower(email), purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_email_otps_expires
  ON public.auth_email_otps (expires_at);

ALTER TABLE public.auth_email_otps ENABLE ROW LEVEL SECURITY;

-- Zero client/anon access to OTP table (server service_role bypasses RLS cleanly)
DROP POLICY IF EXISTS "No public access to auth_email_otps" ON public.auth_email_otps;

CREATE TABLE IF NOT EXISTS public.user_security_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  two_factor_enabled boolean NOT NULL DEFAULT false,
  two_factor_prompt_dismissed boolean NOT NULL DEFAULT false,
  two_factor_enabled_at timestamptz,
  last_otp_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_security_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own security settings" ON public.user_security_settings;
CREATE POLICY "Users can view own security settings"
  ON public.user_security_settings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own security settings" ON public.user_security_settings;
CREATE POLICY "Users can update own security settings"
  ON public.user_security_settings
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own security settings" ON public.user_security_settings;
CREATE POLICY "Users can insert own security settings"
  ON public.user_security_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS require_2fa_all_users boolean NOT NULL DEFAULT false;

GRANT SELECT, INSERT, UPDATE ON public.user_security_settings TO authenticated;
GRANT ALL ON public.auth_email_otps TO service_role;
GRANT ALL ON public.user_security_settings TO service_role;
