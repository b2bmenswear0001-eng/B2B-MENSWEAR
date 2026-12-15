-- Security hardening migration:
-- 1. Remove direct authenticated INSERT/UPDATE policies on user_security_settings so
--    2F-Verify status can ONLY be changed server-side (via service_role after Email OTP verification).
-- 2. Track when global 2F-Verify was enforced so bypassed direct password JWTs are rejected server-side.

DROP POLICY IF EXISTS "Users can insert own security settings" ON public.user_security_settings;
DROP POLICY IF EXISTS "Users can update own security settings" ON public.user_security_settings;

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS require_2fa_enforced_at timestamptz;
