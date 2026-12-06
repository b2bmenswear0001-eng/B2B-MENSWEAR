-- Add gateway refund tracking metadata to public.orders so admin and customer UIs
-- reflect exact Cashfree / Razorpay / manual refund status, IDs, amounts, and holds.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS refund_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refund_status TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refund_amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS refund_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;

COMMENT ON COLUMN public.orders.refund_id IS
  'Gateway or manual refund reference identifier.';
COMMENT ON COLUMN public.orders.refund_status IS
  'Gateway refund lifecycle status (e.g. SUCCESS, PENDING, ONHOLD, CANCELLED, MANUAL).';
COMMENT ON COLUMN public.orders.refund_amount IS
  'Refunded amount in INR.';
COMMENT ON COLUMN public.orders.refund_reason IS
  'Reason or gateway status description (e.g., ONHOLD reason or ARN).';
COMMENT ON COLUMN public.orders.refunded_at IS
  'Timestamp when refund was completed/settled.';
