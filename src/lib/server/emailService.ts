import { Resend } from 'resend';
import { getFirstServerEnv, getServerEnv } from '@/lib/server/env';
import { Order } from '@/types';
import { getAutoPaymentBadge, getAutoRefundChannelDetailedLabel, isManualRefundState } from '@/lib/orderStatus';

export interface EmailSendResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  sandboxBlocked?: boolean;
  error?: string;
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getAdminNotificationEmail(): string {
  return getFirstServerEnv(
    ['ADMIN_NOTIFICATION_EMAIL', 'ADMIN_EMAIL', 'NEXT_PUBLIC_ADMIN_EMAIL'],
    'b2bmenswear0001@gmail.com'
  ).toLowerCase();
}

export function getResendFromEmail(): string {
  return getServerEnv('RESEND_FROM_EMAIL') || 'onboarding@resend.dev';
}

export function isResendSandboxSender(): boolean {
  return /@resend\.dev$/i.test(getResendFromEmail());
}

function getResendClient(): Resend | null {
  const apiKey = getServerEnv('RESEND_API_KEY');
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function wrapEmailLayout(title: string, badge: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background-color:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#111111;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f5;padding:24px 12px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e5e5e5;">
            <tr>
              <td style="background-color:#0A0A0A;padding:20px 24px;border-bottom:3px solid #E50914;">
                <span style="font-size:18px;font-weight:900;letter-spacing:1.5px;color:#ffffff;text-transform:uppercase;">B2B MENSWEAR</span>
                <span style="display:inline-block;margin-left:10px;background-color:#E50914;color:#ffffff;font-size:10px;font-weight:700;padding:3px 8px;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(
                  badge
                )}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <h2 style="margin:0 0 14px 0;font-size:18px;text-transform:uppercase;letter-spacing:0.5px;color:#111111;">${escapeHtml(
                  title
                )}</h2>
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="background-color:#fafafa;padding:16px 24px;border-top:1px solid #e5e5e5;font-size:11px;color:#737373;">
                B2B MENSWEAR · 95/1, S Car St, Tenkasi, Tamil Nadu 627811 · +91 95859 87055
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<EmailSendResult> {
  const client = getResendClient();
  if (!client) {
    return { ok: false, skipped: true, error: 'RESEND_API_KEY is not configured.' };
  }

  const toEmail = params.to.trim();
  const fromEmail = getResendFromEmail();
  const adminEmail = getAdminNotificationEmail();

  if (isResendSandboxSender() && toEmail.toLowerCase() !== adminEmail) {
    return {
      ok: false,
      sandboxBlocked: true,
      error: `Resend onboarding sender (${fromEmail}) can only deliver to ${adminEmail} until your custom domain is verified in Resend.`,
    };
  }

  const from = fromEmail.includes('<') ? fromEmail : `B2B MENSWEAR <${fromEmail}>`;
  const effectiveReplyTo =
    params.replyTo || (!isResendSandboxSender() ? 'support@b2bmenswear.site' : undefined);

  try {
    const { data, error } = await client.emails.send({
      from,
      to: [toEmail],
      subject: params.subject,
      html: params.html,
      ...(effectiveReplyTo ? { replyTo: effectiveReplyTo } : {}),
    });

    if (error) {
      console.error('Resend API error:', error);
      return { ok: false, error: error.message || 'Resend rejected email send.' };
    }

    return { ok: true, id: data?.id };
  } catch (err: any) {
    console.error('Resend request failed:', err);
    return { ok: false, error: err?.message || 'Failed to send email via Resend.' };
  }
}

export async function sendContactInquiryEmail(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}): Promise<EmailSendResult> {
  const adminEmail = getAdminNotificationEmail();
  const html = wrapEmailLayout(
    `New Store Inquiry: ${input.subject}`,
    'Contact Form',
    `
      <p style="margin:0 0 12px 0;font-size:13px;color:#404040;">A customer submitted an inquiry on the Contact Us page:</p>
      <table width="100%" cellpadding="6" cellspacing="0" style="font-size:13px;border-collapse:collapse;border:1px solid #e5e5e5;margin-bottom:16px;">
        <tr><td style="background:#fafafa;font-weight:bold;width:130px;border:1px solid #e5e5e5;">Name</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.name)}</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Email</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.email)}</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Phone</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.phone || 'Not provided')}</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Topic</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.subject)}</td></tr>
      </table>
      <div style="padding:14px;background:#fafafa;border-left:3px solid #E50914;font-size:13px;line-height:1.6;white-space:pre-line;">${escapeHtml(
        input.message
      )}</div>
      <p style="margin:14px 0 0 0;font-size:11px;color:#737373;">Tip: Hit Reply in your inbox to respond directly to ${escapeHtml(
        input.email
      )}.</p>
    `
  );

  return sendEmail({
    to: adminEmail,
    subject: `[Inquiry] ${input.subject} — ${input.name}`,
    html,
    replyTo: input.email,
  });
}

export async function sendNewsletterNotificationEmails(subscriberEmail: string): Promise<{
  adminResult: EmailSendResult;
  customerResult: EmailSendResult;
}> {
  const adminEmail = getAdminNotificationEmail();

  const adminHtml = wrapEmailLayout(
    'New Privilege Club Subscriber',
    'Newsletter',
    `<p style="font-size:13px;color:#404040;">A customer subscribed to the Privilege Club:</p>
     <p style="font-size:14px;font-weight:bold;color:#111111;">${escapeHtml(subscriberEmail)}</p>`
  );

  const welcomeHtml = wrapEmailLayout(
    'Welcome to the B2B MENSWEAR Privilege Club',
    'Welcome',
    `<p style="font-size:13px;color:#404040;line-height:1.6;">Thank you for joining the B2B MENSWEAR Privilege Club.</p>
     <p style="font-size:13px;color:#404040;line-height:1.6;">You will receive early access to private menswear drops, bespoke lookbooks, and store invitations.</p>`
  );

  const [adminResult, customerResult] = await Promise.all([
    sendEmail({
      to: adminEmail,
      subject: `[Privilege Club] New subscriber: ${subscriberEmail}`,
      html: adminHtml,
      replyTo: subscriberEmail,
    }),
    sendEmail({
      to: subscriberEmail,
      subject: 'Welcome to B2B MENSWEAR — Privilege Club Membership Confirmed',
      html: welcomeHtml,
    }),
  ]);

  return { adminResult, customerResult };
}

export async function sendNewReviewAlertEmail(input: {
  productId: string;
  productName?: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
}): Promise<EmailSendResult> {
  const adminEmail = getAdminNotificationEmail();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  const adminLink = siteUrl ? `${siteUrl}/admin` : '/admin';

  const html = wrapEmailLayout(
    'Customer Review Awaiting Approval',
    'Moderation',
    `
      <p style="margin:0 0 12px 0;font-size:13px;color:#404040;">A new customer review has been submitted and is waiting in your Admin Panel approval queue:</p>
      <table width="100%" cellpadding="6" cellspacing="0" style="font-size:13px;border-collapse:collapse;border:1px solid #e5e5e5;margin-bottom:14px;">
        <tr><td style="background:#fafafa;font-weight:bold;width:130px;border:1px solid #e5e5e5;">Product</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.productName || input.productId)}</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Reviewer</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.userName)}${input.verifiedPurchase ? ' (Verified Buyer)' : ''}</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Rating</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.rating)} / 5</td></tr>
        <tr><td style="background:#fafafa;font-weight:bold;border:1px solid #e5e5e5;">Headline</td><td style="border:1px solid #e5e5e5;">${escapeHtml(input.title)}</td></tr>
      </table>
      <div style="padding:12px;background:#fafafa;border-left:3px solid #E50914;font-size:13px;line-height:1.5;">${escapeHtml(input.comment)}</div>
      <p style="margin:14px 0 0 0;font-size:12px;"><a href="${escapeHtml(adminLink)}" style="color:#E50914;font-weight:bold;">Review &amp; Moderate in Admin Panel &rarr;</a></p>
    `
  );

  return sendEmail({
    to: adminEmail,
    subject: `[Review Pending] ${input.rating}★ on ${input.productName || input.productId} by ${input.userName}`,
    html,
  });
}

function buildOrderItemsHtml(order: Order): string {
  return order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px;border:1px solid #e5e5e5;font-size:12px;">${escapeHtml(item.name)} (${escapeHtml(item.size)} / ${escapeHtml(item.color)})</td>
        <td style="padding:8px;border:1px solid #e5e5e5;font-size:12px;text-align:center;">${escapeHtml(item.quantity)}</td>
        <td style="padding:8px;border:1px solid #e5e5e5;font-size:12px;text-align:right;">&#8377;${escapeHtml((item.price * item.quantity).toLocaleString('en-IN'))}</td>
      </tr>`
    )
    .join('');
}

export async function sendOrderLifecycleEmails(
  order: Order,
  event: 'created' | 'payment_confirmed' | 'status_updated' | 'shipped'
): Promise<void> {
  const adminEmail = getAdminNotificationEmail();
  const itemsRows = buildOrderItemsHtml(order);
  const trackingNumber = order.shipment?.trackingNumber || '';
  const trackingUrl = order.shipment?.trackingUrl || '';

  const summaryHtml = `
    <table width="100%" cellpadding="6" cellspacing="0" style="font-size:12px;border-collapse:collapse;border:1px solid #e5e5e5;margin:12px 0;">
      <tr style="background:#fafafa;font-weight:bold;">
        <td style="border:1px solid #e5e5e5;">Garment</td>
        <td style="border:1px solid #e5e5e5;text-align:center;">Qty</td>
        <td style="border:1px solid #e5e5e5;text-align:right;">Total</td>
      </tr>
      ${itemsRows}
    </table>
    <p style="font-size:13px;margin:8px 0;">
      <strong>Order Total:</strong> &#8377;${escapeHtml(order.total.toLocaleString('en-IN'))}<br/>
      <strong>Delivery:</strong> ${escapeHtml(order.deliveryMethodName || order.deliveryMethodCode || 'Standard')}<br/>
      <strong>Order Status:</strong> ${escapeHtml(order.orderStatus)} · <strong>Payment:</strong> ${escapeHtml(getAutoPaymentBadge(order).badgeText)}<br/>
      <strong>Call Confirmation:</strong> ${order.callConfirmationRequested !== false ? 'Requested (store team will call before dispatch for delivery & garment details)' : 'Not requested'}
    </p>
    ${
      trackingNumber
        ? `<p style="font-size:13px;margin:8px 0;padding:10px;background:#fafafa;border-left:3px solid #E50914;">
             <strong>Tracking / AWB:</strong> ${escapeHtml(trackingNumber)}
             ${trackingUrl ? `<br/><a href="${escapeHtml(trackingUrl)}" style="color:#E50914;font-weight:bold;">Track Shipment &rarr;</a>` : ''}
           </p>`
        : ''
    }
  `;

  if (event === 'created' || event === 'payment_confirmed') {
    const adminSubject =
      event === 'payment_confirmed'
        ? `[Paid Order ${order.orderNumber}] ₹${order.total.toLocaleString('en-IN')} confirmed`
        : `[New Order ${order.orderNumber}] ₹${order.total.toLocaleString('en-IN')} from ${order.customer.name}`;

    const adminHtml = wrapEmailLayout(
      event === 'payment_confirmed'
        ? `Online Payment Confirmed: ${order.orderNumber}`
        : `New Order Placed: ${order.orderNumber}`,
      event === 'payment_confirmed' ? 'Paid' : 'New Order',
      `
        <p style="font-size:13px;color:#404040;">
          <strong>Customer:</strong> ${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.email)}, ${escapeHtml(order.customer.phone)})<br/>
          <strong>Address:</strong> ${escapeHtml(order.shippingAddress.street)}, ${escapeHtml(order.shippingAddress.city)}, ${escapeHtml(order.shippingAddress.state)} ${escapeHtml(order.shippingAddress.pincode)}
        </p>
        ${summaryHtml}
      `
    );

    await sendEmail({
      to: adminEmail,
      subject: adminSubject,
      html: adminHtml,
      replyTo: order.customer.email,
    });
  }

  if (order.customer.email) {
    const customerTitle =
      event === 'shipped'
        ? `Your Order ${order.orderNumber} Has Shipped`
        : event === 'status_updated'
          ? `Order ${order.orderNumber} Update: ${order.orderStatus}`
          : event === 'payment_confirmed'
            ? `Payment Confirmed for Order ${order.orderNumber}`
            : `Thank You for Your Order (${order.orderNumber})`;

    const customerHtml = wrapEmailLayout(
      customerTitle,
      order.orderStatus,
      `
        <p style="font-size:13px;color:#404040;">Hi ${escapeHtml(order.customer.name)},</p>
        <p style="font-size:13px;color:#404040;">Here is the latest update on your B2B MENSWEAR order:</p>
        ${summaryHtml}
      `
    );

    await sendEmail({
      to: order.customer.email,
      subject: customerTitle,
      html: customerHtml,
    });
  }
}

export async function sendReturnRequestedEmail(
  order: Order,
  returnReason: string,
  photos: string[] = []
): Promise<void> {
  const adminEmail = getAdminNotificationEmail();
  const safeReason = escapeHtml(returnReason);
  const photoLinksHtml =
    photos.length > 0
      ? `<p style="font-size:12px;margin-top:8px;"><strong>Uploaded Photos (${photos.length}):</strong><br/>${photos
          .map(
            (url, idx) =>
              `<a href="${escapeHtml(url)}" style="color:#E50914;margin-right:10px;">Photo ${idx + 1}</a>`
          )
          .join(' ')}</p>`
      : '';

  const summaryHtml = `
    <p style="font-size:13px;color:#404040;">
      <strong>Order Number:</strong> ${escapeHtml(order.orderNumber)}<br/>
      <strong>Customer:</strong> ${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.email)}, ${escapeHtml(order.customer.phone)})<br/>
      <strong>Order Total:</strong> &#8377;${escapeHtml(order.total.toLocaleString('en-IN'))}<br/>
      <strong>Payment Status:</strong> ${escapeHtml(getAutoPaymentBadge(order).badgeText)}
    </p>
    <p style="font-size:13px;margin:10px 0;padding:10px;background:#fff5f5;border-left:3px solid #E50914;">
      <strong>Return Reason:</strong><br/>${safeReason}
    </p>
    ${photoLinksHtml}
  `;

  await sendEmail({
    to: adminEmail,
    subject: `[Return Requested ${order.orderNumber}] Review photos & approve return`,
    replyTo: order.customer.email,
    html: wrapEmailLayout(`Return Request: ${order.orderNumber}`, 'Return Requested', summaryHtml),
  });

  if (order.customer.email) {
    await sendEmail({
      to: order.customer.email,
      subject: `Return Request Received for Order ${order.orderNumber}`,
      html: wrapEmailLayout(
        `Return Request Submitted (${order.orderNumber})`,
        'Return Requested',
        `<p style="font-size:13px;color:#404040;">Hi ${escapeHtml(order.customer.name)}, we received your return request for order <strong>${escapeHtml(order.orderNumber)}</strong>. Once admin approves it, you will receive instructions to return the product to our store or via courier.</p>${summaryHtml}`
      ),
    });
  }
}

export async function sendReturnDecisionEmail(
  order: Order,
  decision: 'approved' | 'rejected' | 'received',
  note: string
): Promise<void> {
  if (!order.customer.email) return;
  const title =
    decision === 'approved'
      ? `Return Approved for Order ${order.orderNumber}`
      : decision === 'received'
      ? `Returned Product Received for Order ${order.orderNumber}`
      : `Return Request Update for Order ${order.orderNumber}`;

  const bodyText =
    decision === 'approved'
      ? `Your return request for <strong>${escapeHtml(order.orderNumber)}</strong> has been <strong>approved</strong>. Open <strong>My Orders</strong> in your account to either drop off the product at our store or enter your return courier details (Courier Name &amp; Tracking ID).`
      : decision === 'received'
      ? `Our store has received your returned garment for order <strong>${escapeHtml(order.orderNumber)}</strong>. Our team will now approve your refund shortly.`
      : `Your return request for order <strong>${escapeHtml(order.orderNumber)}</strong> could not be approved.`;

  await sendEmail({
    to: order.customer.email,
    subject: title,
    html: wrapEmailLayout(
      title,
      decision.toUpperCase(),
      `<p style="font-size:13px;color:#404040;">Hi ${escapeHtml(order.customer.name)},</p>
       <p style="font-size:13px;color:#404040;">${bodyText}</p>
       <p style="font-size:13px;margin:10px 0;padding:10px;background:#fafafa;border-left:3px solid #E50914;"><strong>Store Note:</strong> ${escapeHtml(note)}</p>`
    ),
  });
}

export async function sendReturnDispatchEmail(order: Order): Promise<void> {
  const adminEmail = getAdminNotificationEmail();
  const detailsHtml = `
    <p style="font-size:13px;color:#404040;">
      <strong>Order Number:</strong> ${escapeHtml(order.orderNumber)}<br/>
      <strong>Customer:</strong> ${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.phone)})<br/>
      <strong>Return Mode:</strong> ${order.returnDeliveryMode === 'courier' ? 'Courier Service to Store' : 'Customer Store Drop-off'}<br/>
      ${order.returnCourierName ? `<strong>Courier Service:</strong> ${escapeHtml(order.returnCourierName)}<br/>` : ''}
      ${order.returnTrackingNumber ? `<strong>Return Tracking / AWB:</strong> ${escapeHtml(order.returnTrackingNumber)}<br/>` : ''}
      ${order.returnCourierNotes ? `<strong>Customer Notes:</strong> ${escapeHtml(order.returnCourierNotes)}<br/>` : ''}
    </p>
  `;

  await sendEmail({
    to: adminEmail,
    subject: `[Return Dispatched ${order.orderNumber}] ${order.returnDeliveryMode === 'courier' ? order.returnTrackingNumber : 'Store Drop-off Scheduled'}`,
    replyTo: order.customer.email,
    html: wrapEmailLayout(`Return Dispatch Info: ${order.orderNumber}`, order.returnStatus || 'In Transit', detailsHtml),
  });
}

export async function sendRefundProcessedEmail(
  order: Order,
  amountInr: number,
  refundStatus: string,
  refundDetail: string
): Promise<void> {
  if (!order.customer.email) return;

  const normalizedStatus = String(refundStatus || '').toUpperCase();
  const isManual = isManualRefundState({
    refundStatus: normalizedStatus,
    refundMethod: order.refundMethod,
    refundId: order.refundId,
  });
  const isCompleted = normalizedStatus === 'SUCCESS' || isManual;
  const channelLabel = getAutoRefundChannelDetailedLabel({
    ...order,
    refundStatus: normalizedStatus,
  });
  const statusLabel = isCompleted
    ? `Refund Processed via ${channelLabel}`
    : `Refund Queued (${normalizedStatus || 'PENDING'})`;
  const safeDetail = escapeHtml(refundDetail);

  await sendEmail({
    to: order.customer.email,
    subject: `${statusLabel} for Order ${order.orderNumber} (₹${amountInr.toLocaleString('en-IN')})`,
    html: wrapEmailLayout(
      `${statusLabel}: ${order.orderNumber}`,
      refundStatus || 'Refund',
      `
        <p style="font-size:13px;color:#404040;">Hi ${escapeHtml(order.customer.name)},</p>
        <p style="font-size:13px;color:#404040;">
          A refund of <strong>&#8377;${escapeHtml(amountInr.toLocaleString('en-IN'))}</strong> has been ${isCompleted ? 'completed' : 'initiated'} for order <strong>${escapeHtml(order.orderNumber)}</strong> via <strong>${escapeHtml(channelLabel)}</strong>.
        </p>
        <p style="font-size:13px;margin:10px 0;padding:10px;background:#f9f5ff;border-left:3px solid #6b21a8;">
          <strong>Refund Reference:</strong> ${escapeHtml(order.refundId || 'Assigned')}<br/>
          <strong>Refund Channel:</strong> ${escapeHtml(channelLabel)}<br/>
          <strong>Status:</strong> ${escapeHtml(normalizedStatus || 'PROCESSED')}<br/>
          <strong>Details:</strong> ${safeDetail}
        </p>
      `
    ),
  });
}

export async function sendAuthOtpEmail(params: {
  to: string;
  code: string;
  purpose: 'signup' | 'login_otp' | 'login_2fa' | 'enable_2fa' | 'disable_2fa' | 'password_reset';
  customerName?: string;
  expiresMinutes?: number;
}): Promise<EmailSendResult> {
  const expiresMinutes = params.expiresMinutes ?? 10;
  const purposeMeta: Record<
    typeof params.purpose,
    { badge: string; heading: string; subject: string; intro: string }
  > = {
    signup: {
      badge: 'Account Verification OTP',
      heading: 'Verify Your Email to Create Account',
      subject: `${params.code} is your B2B MENSWEAR account verification OTP`,
      intro: 'Enter the 6-digit verification code below to complete creating your B2B MENSWEAR account:',
    },
    login_otp: {
      badge: 'Email OTP Login',
      heading: 'One-Time Sign In Verification Code',
      subject: `${params.code} is your B2B MENSWEAR login OTP`,
      intro: 'Use this one-time verification code to sign in to your B2B MENSWEAR account:',
    },
    login_2fa: {
      badge: '2F-Verify Security Code',
      heading: 'Two-Factor Login Verification (2F-Verify)',
      subject: `${params.code} — B2B MENSWEAR 2F-Verify login code`,
      intro:
        'Your password was verified. Enter this 2F-Verify security code to finish signing in to your account:',
    },
    enable_2fa: {
      badge: 'Enable 2F-Verify',
      heading: 'Confirm Turning On 2F-Verify',
      subject: `${params.code} — Confirm enabling 2F-Verify on B2B MENSWEAR`,
      intro: 'Enter this code in your account settings to activate 2-Step Verification (2F-Verify):',
    },
    disable_2fa: {
      badge: 'Disable 2F-Verify',
      heading: 'Confirm Disabling 2F-Verify',
      subject: `${params.code} — Confirm turning off 2F-Verify on B2B MENSWEAR`,
      intro: 'Enter this verification code to turn off 2-Step Verification (2F-Verify) on your account:',
    },
    password_reset: {
      badge: 'Password Reset OTP',
      heading: 'Reset Your Account Password',
      subject: `${params.code} — B2B MENSWEAR password reset OTP`,
      intro: 'Enter this 6-digit OTP code along with your new password to reset access to your account:',
    },
  };

  const meta = purposeMeta[params.purpose];
  const greetingName = params.customerName ? ` ${escapeHtml(params.customerName)}` : '';

  const bodyHtml = `
    <p style="font-size:13px;color:#404040;margin:0 0 12px 0;">Hi${greetingName},</p>
    <p style="font-size:13px;color:#404040;margin:0 0 18px 0;">${escapeHtml(meta.intro)}</p>
    <div style="margin:18px 0;padding:18px;background-color:#0A0A0A;border-left:4px solid #E50914;text-align:center;">
      <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#a3a3a3;margin-bottom:6px;">VERIFICATION CODE</span>
      <span style="font-family:Consolas,Monaco,monospace;font-size:32px;font-weight:900;letter-spacing:8px;color:#ffffff;">${escapeHtml(
        params.code
      )}</span>
    </div>
    <p style="font-size:12px;color:#525252;margin:14px 0 6px 0;">
      This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used once.
    </p>
    <p style="font-size:11px;color:#737373;margin:0;">
      For your security, never share this OTP with anyone. If you did not request this email, please ignore it or secure your password immediately.
    </p>
  `;

  return sendEmail({
    to: params.to,
    subject: meta.subject,
    html: wrapEmailLayout(meta.heading, meta.badge, bodyHtml),
  });
}

export async function send2FAStatusChangedEmail(params: {
  to: string;
  enabled: boolean;
  customerName?: string;
}): Promise<EmailSendResult> {
  const greetingName = params.customerName ? ` ${escapeHtml(params.customerName)}` : '';
  const subject = params.enabled
    ? '2F-Verify Turned On for Your B2B MENSWEAR Account'
    : '2F-Verify Turned Off on Your B2B MENSWEAR Account';

  const bodyHtml = params.enabled
    ? `
      <p style="font-size:13px;color:#404040;">Hi${greetingName},</p>
      <p style="font-size:13px;color:#404040;">
        <strong>2-Step Verification (2F-Verify)</strong> is now <strong>ACTIVE</strong> on your B2B MENSWEAR account.
      </p>
      <p style="font-size:12px;color:#525252;padding:12px;background:#f0fdf4;border-left:3px solid #16a34a;">
        From now on, signing in with your password will also require a 6-digit 2F-Verify OTP sent to your email.
      </p>
    `
    : `
      <p style="font-size:13px;color:#404040;">Hi${greetingName},</p>
      <p style="font-size:13px;color:#404040;">
        <strong>2-Step Verification (2F-Verify)</strong> has been <strong>turned off</strong> on your B2B MENSWEAR account.
      </p>
      <p style="font-size:12px;color:#525252;padding:12px;background:#fff7ed;border-left:3px solid #ea580c;">
        We strongly recommend keeping 2F-Verify enabled from your Account Profile settings to protect your orders and personal details.
      </p>
    `;

  return sendEmail({
    to: params.to,
    subject,
    html: wrapEmailLayout(
      params.enabled ? '2F-Verify Enabled' : '2F-Verify Disabled',
      'Account Security',
      bodyHtml
    ),
  });
}
