import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { isValidIndianPincode, normalizePincode } from '@/lib/geo';
import { parsePincodesCsv } from '@/lib/server/shippingService';
import { createServiceRoleClient, isSchemaMissingError } from '@/lib/server/supabaseAdmin';
import { deliveryPincodeFromRow, deliveryProviderFromRow } from '@/lib/supabaseMappers';
import { CourierCode, PincodeVerificationStatus } from '@/types';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES: PincodeVerificationStatus[] = [
  'verified_available',
  'not_serviceable',
  'not_verified',
];

export async function GET(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({
      pincodes: [],
      serviceRoleConfigured: false,
      migrationRequired: false,
    });
  }

  const { searchParams } = new URL(req.url);
  const rawQuery = (searchParams.get('q') || '').trim();
  const query = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, '').trim();

  let dbQuery = serviceClient
    .from('delivery_pincodes')
    .select('*, pincode_courier_availability(*, delivery_providers(code, display_name, name))')
    .order('pincode', { ascending: true })
    .limit(500);

  if (query) {
    dbQuery = dbQuery.or(`pincode.ilike.%${query}%,city.ilike.%${query}%,state.ilike.%${query}%`);
  }

  const { data, error } = await dbQuery;
  if (error) {
    if (isSchemaMissingError(error)) {
      return NextResponse.json({
        pincodes: [],
        serviceRoleConfigured: true,
        migrationRequired: true,
      });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    pincodes: (data || []).map(deliveryPincodeFromRow),
    serviceRoleConfigured: true,
    migrationRequired: false,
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
      {
        code: 'SERVICE_ROLE_MISSING',
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to manage PIN codes.',
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();

    const { data: providersData, error: provErr } = await serviceClient
      .from('delivery_providers')
      .select('*');
    if (provErr) {
      return NextResponse.json(
        { error: provErr.message, migrationRequired: isSchemaMissingError(provErr) },
        { status: isSchemaMissingError(provErr) ? 503 : 400 }
      );
    }

    const providers = (providersData || []).map(deliveryProviderFromRow);
    const providerByCode = new Map(providers.map((p) => [p.code, p]));

    // Bulk CSV import path
    if (typeof body.csvText === 'string') {
      const parsed = parsePincodesCsv(body.csvText);
      if (parsed.validRows.length === 0) {
        return NextResponse.json(
          {
            error: parsed.errors[0]?.message || 'No valid PIN code rows found in CSV.',
            errors: parsed.errors,
          },
          { status: 400 }
        );
      }

      const pincodePayload = parsed.validRows.map((r) => ({
        pincode: r.pincode,
        city: r.city,
        state: r.state,
        is_active: r.isActive,
      }));

      const { data: upsertedPins, error: pinErr } = await serviceClient
        .from('delivery_pincodes')
        .upsert(pincodePayload, { onConflict: 'pincode' })
        .select('id, pincode');

      if (pinErr) {
        return NextResponse.json({ error: pinErr.message }, { status: 400 });
      }

      const pinIdByCode = new Map((upsertedPins || []).map((p: any) => [p.pincode, p.id]));
      const availabilityRows: any[] = [];

      for (const row of parsed.validRows) {
        const pinId = pinIdByCode.get(row.pincode);
        if (!pinId) continue;

        (['st_courier', 'professional_courier', 'india_post'] as CourierCode[]).forEach((code) => {
          const prov = providerByCode.get(code);
          if (!prov) return;
          const entry = row.providers[code];
          availabilityRows.push({
            pincode_id: pinId,
            provider_id: prov.id,
            verification_status: entry.verificationStatus,
            is_serviceable: entry.verificationStatus === 'verified_available',
            shipping_charge: entry.shippingCharge,
          });
        });
      }

      if (availabilityRows.length > 0) {
        const { error: avErr } = await serviceClient
          .from('pincode_courier_availability')
          .upsert(availabilityRows, { onConflict: 'pincode_id,provider_id' });

        if (avErr) {
          return NextResponse.json({ error: avErr.message }, { status: 400 });
        }
      }

      return NextResponse.json({
        importedCount: parsed.validRows.length,
        skippedCount: parsed.errors.length,
        errors: parsed.errors,
      });
    }

    // Single PIN code upsert path
    const cleanPin = normalizePincode(body.pincode);
    if (!isValidIndianPincode(cleanPin)) {
      return NextResponse.json(
        { error: 'Please enter a valid 6-digit Indian PIN code (first digit 1-9).' },
        { status: 400 }
      );
    }

    const { data: savedPin, error: pinUpsertErr } = await serviceClient
      .from('delivery_pincodes')
      .upsert(
        {
          pincode: cleanPin,
          city: String(body.city || '').trim(),
          state: String(body.state || '').trim(),
          is_active: body.isActive !== undefined ? Boolean(body.isActive) : true,
        },
        { onConflict: 'pincode' }
      )
      .select('id')
      .single();

    if (pinUpsertErr || !savedPin) {
      return NextResponse.json({ error: pinUpsertErr?.message || 'Failed to save PIN code.' }, { status: 400 });
    }

    const couriersInput = (body.couriers || {}) as Record<
      string,
      { verificationStatus?: PincodeVerificationStatus; shippingCharge?: number | null; estimatedDays?: string | null }
    >;

    const availabilityPayload = (['st_courier', 'professional_courier', 'india_post'] as CourierCode[])
      .map((code) => {
        const prov = providerByCode.get(code);
        if (!prov) return null;
        const cfg = couriersInput[code] || {};
        const status: PincodeVerificationStatus = ALLOWED_STATUSES.includes(
          cfg.verificationStatus as PincodeVerificationStatus
        )
          ? (cfg.verificationStatus as PincodeVerificationStatus)
          : 'not_verified';

        const overrideCharge =
          cfg.shippingCharge !== null && cfg.shippingCharge !== undefined && String(cfg.shippingCharge) !== ''
            ? Math.max(0, Math.round(Number(cfg.shippingCharge) * 100) / 100)
            : null;

        return {
          pincode_id: savedPin.id,
          provider_id: prov.id,
          verification_status: status,
          is_serviceable: status === 'verified_available',
          shipping_charge: Number.isFinite(overrideCharge as number) ? overrideCharge : null,
          estimated_days: cfg.estimatedDays ? String(cfg.estimatedDays).trim() : null,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (availabilityPayload.length > 0) {
      const { error: avErr } = await serviceClient
        .from('pincode_courier_availability')
        .upsert(availabilityPayload, { onConflict: 'pincode_id,provider_id' });

      if (avErr) {
        return NextResponse.json({ error: avErr.message }, { status: 400 });
      }
    }

    return NextResponse.json({ success: true, pincode: cleanPin });
  } catch (err) {
    console.error('POST /api/admin/delivery/pincodes error:', err);
    return NextResponse.json({ error: 'Failed to save PIN code configuration.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({ error: 'Server service role key missing.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'PIN code record ID is required.' }, { status: 400 });
    }

    const { error } = await serviceClient
      .from('delivery_pincodes')
      .update({ is_active: Boolean(body.isActive) })
      .eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/admin/delivery/pincodes error:', err);
    return NextResponse.json({ error: 'Failed to toggle PIN code.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const serviceClient = createServiceRoleClient();
  if (!serviceClient) {
    return NextResponse.json({ error: 'Server service role key missing.' }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'PIN code ID is required.' }, { status: 400 });
  }

  const { error } = await serviceClient.from('delivery_pincodes').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
