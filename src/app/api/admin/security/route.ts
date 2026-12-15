import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { getResendFromEmail, isResendSandboxSender } from '@/lib/server/emailService';
import { getSiteUrl } from '@/lib/seo';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server database key is not configured.' },
      { status: 503 }
    );
  }

  const [{ data: siteRow }, { data: secRows }, usersPage] = await Promise.all([
    serviceClient
      .from('site_settings')
      .select('require_2fa_all_users')
      .eq('singleton_key', 'default')
      .maybeSingle(),
    serviceClient
      .from('user_security_settings')
      .select('user_id, two_factor_enabled, two_factor_prompt_dismissed'),
    serviceClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  const totalUsers = usersPage.data?.users?.length || secRows?.length || 0;
  const usersWith2FA = (secRows || []).filter((r) => Boolean(r.two_factor_enabled)).length;
  const usersPromptDismissed = (secRows || []).filter((r) => Boolean(r.two_factor_prompt_dismissed)).length;
  const siteUrl = getSiteUrl();

  return NextResponse.json({
    ok: true,
    require2faAllUsers: Boolean(siteRow?.require_2fa_all_users),
    stats: {
      totalUsers,
      usersWith2FA,
      usersPromptDismissed,
    },
    resendFromEmail: getResendFromEmail(),
    isResendSandbox: isResendSandboxSender(),
    sitemapUrl: `${siteUrl}/sitemap.xml`,
    robotsUrl: `${siteUrl}/robots.txt`,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      { code: 'SERVICE_ROLE_MISSING', error: 'Server database key is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const requireAll = Boolean(body.require2faAllUsers);

    if (requireAll && isResendSandboxSender()) {
      return NextResponse.json(
        {
          error:
            'Resend sender is still onboarding@resend.dev. Configure a verified domain RESEND_FROM_EMAIL before enforcing 2F-Verify for all users.',
        },
        { status: 400 }
      );
    }

    const { error } = await serviceClient
      .from('site_settings')
      .update({
        require_2fa_all_users: requireAll,
        require_2fa_enforced_at: requireAll ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('singleton_key', 'default');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      require2faAllUsers: requireAll,
      message: requireAll
        ? '2F-Verify is now REQUIRED for all user logins.'
        : '2F-Verify switched back to Optional (Users are asked/suggested to turn it on).',
    });
  } catch (err) {
    console.error('POST /api/admin/security error:', err);
    return NextResponse.json({ error: 'Failed to update security rollout setting.' }, { status: 500 });
  }
}
