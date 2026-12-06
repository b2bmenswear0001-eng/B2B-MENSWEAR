-- Add customer call confirmation flag and return request metadata to public.orders.
-- Non-destructive migration preserving existing orders and coupons history.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS call_confirmation_requested BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS return_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_requested_at TIMESTAMPTZ;

COMMENT ON COLUMN public.orders.call_confirmation_requested IS
  'Whether customer requested or confirmed pre-dispatch phone call for delivery & product info.';
COMMENT ON COLUMN public.orders.return_reason IS
  'Customer-submitted reason when requesting a return after delivery.';
COMMENT ON COLUMN public.orders.return_requested_at IS
  'Timestamp when the customer submitted a return request.';
