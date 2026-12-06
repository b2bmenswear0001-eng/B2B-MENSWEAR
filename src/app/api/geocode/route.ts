import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/server/rateLimit';

export const dynamic = 'force-dynamic';

const NOMINATIM_HEADERS = {
  Accept: 'application/json',
  'Accept-Language': 'en',
  'User-Agent': 'B2BMenswearStorefront/1.0 (store-locator-geocode)',
};

export async function GET(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'geocode_lookup', 40, 60 * 1000);
  if (rateLimited) return rateLimited;

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get('q') || '').trim();
  const lat = (searchParams.get('lat') || '').trim();
  const lon = (searchParams.get('lon') || '').trim();

  try {
    if (lat && lon) {
      const latNum = Number(lat);
      const lonNum = Number(lon);
      if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
        return NextResponse.json({ error: 'Invalid coordinates.' }, { status: 400 });
      }

      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        latNum
      )}&lon=${encodeURIComponent(lonNum)}&addressdetails=1`;

      const res = await fetch(url, {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) {
        return NextResponse.json(
          { error: 'Reverse geocoding service unavailable.' },
          { status: 502 }
        );
      }

      const data = await res.json();
      const addr = data?.address || {};
      return NextResponse.json({
        result: {
          displayName: data?.display_name || '',
          latitude: Number(data?.lat ?? latNum),
          longitude: Number(data?.lon ?? lonNum),
          address: [addr.house_number, addr.road, addr.suburb || addr.neighbourhood]
            .filter(Boolean)
            .join(', '),
          city: addr.city || addr.town || addr.village || addr.county || '',
          state: addr.state || '',
          pincode: String(addr.postcode || '').replace(/\D/g, '').slice(0, 6),
        },
      });
    }

    if (!query || query.length < 2) {
      return NextResponse.json(
        { error: 'Enter at least 2 characters to search a location.' },
        { status: 400 }
      );
    }

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      query
    )}&addressdetails=1&limit=5`;

    const res = await fetch(url, {
      headers: NOMINATIM_HEADERS,
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: 'Location search service unavailable right now.' },
        { status: 502 }
      );
    }

    const rows = (await res.json()) as any[];
    const results = (Array.isArray(rows) ? rows : []).map((row) => {
      const addr = row?.address || {};
      return {
        displayName: row.display_name || '',
        latitude: Number(row.lat),
        longitude: Number(row.lon),
        address: [addr.house_number, addr.road, addr.suburb || addr.neighbourhood]
          .filter(Boolean)
          .join(', '),
        city: addr.city || addr.town || addr.village || addr.county || '',
        state: addr.state || '',
        pincode: String(addr.postcode || '').replace(/\D/g, '').slice(0, 6),
      };
    });

    return NextResponse.json({ results });
  } catch (err) {
    console.error('GET /api/geocode error:', err);
    return NextResponse.json(
      { error: 'Could not reach OpenStreetMap location search.' },
      { status: 502 }
    );
  }
}
