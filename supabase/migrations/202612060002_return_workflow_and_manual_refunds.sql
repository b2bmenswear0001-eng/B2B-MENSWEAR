-- Complete Return Approval, Damage Photo Evidence, Customer Return Dispatch / Courier Details,
-- Store Receipt Confirmation, and Manual Refund (GPay / Cash / Bank) Metadata on public.orders.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS return_status TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS return_delivery_mode TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_courier_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_tracking_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_courier_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_admin_note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS return_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS return_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_method TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refund_reference TEXT NOT NULL DEFAULT '';

COMMENT ON COLUMN public.orders.return_status IS
  'Lifecycle status for customer returns: Requested | Approved | Rejected | In Transit | Dropoff Scheduled | Received.';
COMMENT ON COLUMN public.orders.return_photos IS
  'Array of public storage URLs showing garment damage or condition uploaded by customer.';
COMMENT ON COLUMN public.orders.return_delivery_mode IS
  'How customer returns the item: self_dropoff or courier.';
COMMENT ON COLUMN public.orders.return_courier_name IS
  'Courier company used by customer to return item to the store.';
COMMENT ON COLUMN public.orders.return_tracking_number IS
  'Return shipment tracking/AWB number entered by customer.';
COMMENT ON COLUMN public.orders.return_courier_notes IS
  'Customer notes regarding courier dispatch or store drop-off schedule.';
COMMENT ON COLUMN public.orders.return_admin_note IS
  'Admin review instructions or rejection note on the return request.';
COMMENT ON COLUMN public.orders.return_approved_at IS
  'Timestamp when admin approved the return request.';
COMMENT ON COLUMN public.orders.return_received_at IS
  'Timestamp when the returned item was physically received and inspected at the store.';
COMMENT ON COLUMN public.orders.refund_method IS
  'Refund payout channel: cashfree | razorpay | manual_gpay | manual_cash | manual_bank.';
COMMENT ON COLUMN public.orders.refund_reference IS
  'UPI/GPay UTR, Cash voucher/note, Bank ref, or gateway cf_refund_id.';
