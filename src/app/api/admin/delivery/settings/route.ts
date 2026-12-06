import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { isValidLatitude, isValidLongitude, normalizePincode, isValidIndianPincode } from '@/lib/geo';
import { loadShippingContext } from '@/lib/server/shippingService';
import { createServiceRoleClient, isSchemaMissingError } from '@/lib/server/supabaseAdmin';
import { siteSettingsFromRow } from '@/lib/supabaseMappers';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_HERO_IMAGE_URL,
  normalizeHexColor,
  sanitizeCtaLink,
} from '@/lib/theme';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const context = await loadShippingContext({ includeAdminNotes: true });
  return NextResponse.json(
    {
      settings: context.settings,
      primaryStore: context.primaryStore,
      siteSettings: context.siteSettings,
      migrationRequired: context.migrationRequired,
      serviceRoleConfigured: Boolean(createServiceRoleClient()),
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  );
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json(
      {
        code: 'SERVICE_ROLE_MISSING',
        error:
          'SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY must be configured in server runtime secrets to save settings.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();

    if (body.shippingSettings) {
      const s = body.shippingSettings;
      const threshold = Number(s.freeShippingThreshold);
      const radius = Number(s.pickupRadiusKm);

      if (!Number.isFinite(threshold) || threshold < 0) {
        return NextResponse.json({ error: 'Free shipping threshold must be >= 0.' }, { status: 400 });
      }
      if (!Number.isFinite(radius) || radius < 0) {
        return NextResponse.json({ error: 'Pickup radius must be >= 0 KM.' }, { status: 400 });
      }

      const { error } = await serviceClient.from('shipping_settings').upsert(
        {
          singleton_key: 'default',
          free_shipping_enabled: Boolean(s.freeShippingEnabled),
          free_shipping_threshold: Math.round(threshold * 100) / 100,
          threshold_operator: s.thresholdOperator === 'gte' ? 'gte' : 'gt',
          applicable_methods: Array.isArray(s.applicableMethods)
            ? s.applicableMethods.filter((m: unknown) =>
                ['st_courier', 'professional_courier', 'india_post'].includes(String(m))
              )
            : ['st_courier', 'professional_courier', 'india_post'],
          apply_after_discount: Boolean(s.applyAfterDiscount),
          pickup_enabled: Boolean(s.pickupEnabled),
          pickup_radius_km: Math.round(radius * 100) / 100,
          unverified_pincode_policy:
            s.unverifiedPincodePolicy === 'admin_manual_review' ? 'admin_manual_review' : 'block',
        },
        { onConflict: 'singleton_key' }
      );

      if (error) {
        return NextResponse.json(
          { error: error.message, migrationRequired: isSchemaMissingError(error) },
          { status: isSchemaMissingError(error) ? 503 : 400 }
        );
      }
    }

    if (body.storeLocation) {
      const st = body.storeLocation;
      const lat = st.latitude === '' || st.latitude === null || st.latitude === undefined ? null : Number(st.latitude);
      const lon = st.longitude === '' || st.longitude === null || st.longitude === undefined ? null : Number(st.longitude);

      if (lat !== null && !isValidLatitude(lat)) {
        return NextResponse.json({ error: 'Store latitude must be between -90 and 90.' }, { status: 400 });
      }
      if (lon !== null && !isValidLongitude(lon)) {
        return NextResponse.json({ error: 'Store longitude must be between -180 and 180.' }, { status: 400 });
      }

      const cleanPin = st.pincode ? normalizePincode(st.pincode) : '';
      if (cleanPin && !isValidIndianPincode(cleanPin)) {
        return NextResponse.json({ error: 'Store PIN code must be a valid 6-digit Indian PIN.' }, { status: 400 });
      }

      const radius = Number(st.pickupRadiusKm ?? 5);
      if (!Number.isFinite(radius) || radius < 0) {
        return NextResponse.json({ error: 'Store pickup radius must be >= 0 KM.' }, { status: 400 });
      }

      if (Boolean(st.isActive) && (lat === null || lon === null)) {
        return NextResponse.json(
          { error: 'Please set valid store latitude and longitude before enabling In-Store Self Collection.' },
          { status: 400 }
        );
      }

      const { error } = await serviceClient.from('store_locations').upsert(
        {
          code: 'primary',
          store_name: String(st.storeName || 'B2B MENSWEAR Store').trim(),
          address: String(st.address || '').trim(),
          city: String(st.city || '').trim(),
          state: String(st.state || '').trim(),
          pincode: cleanPin || null,
          latitude: lat,
          longitude: lon,
          pickup_radius_km: Math.round(radius * 100) / 100,
          is_active: Boolean(st.isActive),
          opening_hours: String(st.openingHours || '').trim(),
          pickup_instructions: String(st.pickupInstructions || '').trim(),
          contact_phone: String(st.contactPhone || '').trim(),
          contact_email: String(st.contactEmail || '').trim(),
        },
        { onConflict: 'code' }
      );

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }

    let savedSiteSettings = null;
    if (body.siteSettings) {
      const existing = (await loadShippingContext({ includeAdminNotes: false })).siteSettings;
      const ss = body.siteSettings;
      const hasReturnField = Object.prototype.hasOwnProperty.call(ss, 'returnWindowDays');
      const hasCancelField = Object.prototype.hasOwnProperty.call(ss, 'cancellationWindowHours');

      const returnDays = !hasReturnField
        ? existing.returnWindowDays
        : ss.returnWindowDays === '' || ss.returnWindowDays === null || ss.returnWindowDays === undefined
          ? null
          : Math.max(0, Math.floor(Number(ss.returnWindowDays)));
      const cancelHours = !hasCancelField
        ? existing.cancellationWindowHours
        : ss.cancellationWindowHours === '' || ss.cancellationWindowHours === null || ss.cancellationWindowHours === undefined
          ? null
          : Math.max(0, Math.floor(Number(ss.cancellationWindowHours)));

      const strOrExisting = (key: keyof typeof existing, fallback = '') =>
        Object.prototype.hasOwnProperty.call(ss, key)
          ? String(ss[key] ?? '').trim()
          : String(existing[key] ?? fallback).trim();

      const accentColor = Object.prototype.hasOwnProperty.call(ss, 'accentColor')
        ? normalizeHexColor(ss.accentColor, existing.accentColor || DEFAULT_ACCENT_COLOR)
        : normalizeHexColor(existing.accentColor, DEFAULT_ACCENT_COLOR);

      const { data: upsertedRow, error } = await serviceClient
        .from('site_settings')
        .upsert(
          {
            singleton_key: 'default',
            legal_business_name: strOrExisting('legalBusinessName', 'B2B MENSWEAR') || 'B2B MENSWEAR',
            brand_name: strOrExisting('brandName', 'B2B MENSWEAR') || 'B2B MENSWEAR',
            support_email: strOrExisting('supportEmail'),
            support_phone: strOrExisting('supportPhone'),
            support_hours: strOrExisting('supportHours'),
            registered_address: strOrExisting('registeredAddress'),
            gst_number: strOrExisting('gstNumber'),
            business_registration_number: strOrExisting('businessRegistrationNumber'),
            return_window_days: Number.isFinite(returnDays as number) ? returnDays : null,
            cancellation_window_hours: Number.isFinite(cancelHours as number) ? cancelHours : null,
            refund_processing_days: strOrExisting('refundProcessingDays'),
            accent_color: accentColor,
            hero_badge: strOrExisting('heroBadge'),
            hero_title: strOrExisting('heroTitle', 'STYLE THAT DEFINES YOU.') || 'STYLE THAT DEFINES YOU.',
            hero_highlight_word: strOrExisting('heroHighlightWord'),
            hero_subtitle: strOrExisting('heroSubtitle'),
            hero_primary_cta_text: strOrExisting('heroPrimaryCtaText', 'Shop Now') || 'Shop Now',
            hero_primary_cta_link: sanitizeCtaLink(
              strOrExisting('heroPrimaryCtaLink', '/shop'),
              '/shop'
            ),
            hero_secondary_cta_text: strOrExisting('heroSecondaryCtaText'),
            hero_secondary_cta_link: sanitizeCtaLink(
              strOrExisting('heroSecondaryCtaLink', '/categories'),
              '/categories'
            ),
            hero_image_url: sanitizeCtaLink(
              strOrExisting('heroImageUrl', DEFAULT_HERO_IMAGE_URL),
              DEFAULT_HERO_IMAGE_URL
            ),
            editorial_atelier_badge: strOrExisting('editorialAtelierBadge', 'Direct From Atelier'),
            editorial_atelier_text: strOrExisting('editorialAtelierText'),
            editorial_eyebrow: strOrExisting('editorialEyebrow', 'The B2B Difference'),
            editorial_title: strOrExisting('editorialTitle', 'Precision Engineering In Every Stitch'),
            editorial_subtitle: strOrExisting('editorialSubtitle'),
          },
          { onConflict: 'singleton_key' }
        )
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      if (upsertedRow) {
        savedSiteSettings = siteSettingsFromRow(upsertedRow);
      }
    }

    const refreshed = await loadShippingContext({ includeAdminNotes: true });
    return NextResponse.json({
      settings: refreshed.settings,
      primaryStore: refreshed.primaryStore,
      siteSettings: savedSiteSettings || refreshed.siteSettings,
    });
  } catch (err) {
    console.error('PUT /api/admin/delivery/settings error:', err);
    return NextResponse.json({ error: 'Failed to save configuration.' }, { status: 500 });
  }
}
