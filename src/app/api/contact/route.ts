import { NextRequest, NextResponse } from 'next/server';
import { sendContactInquiryEmail } from '@/lib/server/emailService';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { enforceRateLimit } from '@/lib/server/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'contact_form', 5, 10 * 60 * 1000);
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const subject = String(body.subject || 'General Inquiry').trim();
    const message = String(body.message || '').trim();

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (message.length < 5 || message.length > 4000) {
      return NextResponse.json(
        { error: 'Please provide your inquiry details (at least 5 characters).' },
        { status: 400 }
      );
    }

    const inquiryId = `inq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const serviceClient = createServiceRoleClient();
    let dbSaved = false;

    if (serviceClient) {
      const { error: dbErr } = await serviceClient.from('contact_inquiries').insert({
        id: inquiryId,
        name,
        email,
        phone,
        subject,
        message,
        email_sent: false,
        status: 'new',
      });
      if (!dbErr) {
        dbSaved = true;
      }
    }

    const result = await sendContactInquiryEmail({ name, email, phone, subject, message });

    if (serviceClient && dbSaved && result.ok) {
      await serviceClient
        .from('contact_inquiries')
        .update({ email_sent: true })
        .eq('id', inquiryId);
    }

    if (!result.ok && !dbSaved) {
      return NextResponse.json(
        { error: result.error || 'Could not deliver inquiry right now.' },
        { status: result.skipped ? 503 : 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      inquiryId: dbSaved ? inquiryId : undefined,
      emailId: result.id,
      message: 'Your inquiry has been delivered to our team.',
    });
  } catch (err) {
    console.error('POST /api/contact error:', err);
    return NextResponse.json({ error: 'Failed to submit contact inquiry.' }, { status: 500 });
  }
}
