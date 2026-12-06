import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/lib/server/auth';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { productFromRow } from '@/lib/supabaseMappers';

export const dynamic = 'force-dynamic';

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `garment-${Date.now()}`;
}

function computeDiscountPercentage(price: number, originalPrice?: number | null): number {
  if (!originalPrice || !Number.isFinite(originalPrice) || originalPrice <= price) {
    return 0;
  }
  return Math.max(0, Math.min(95, Math.round(((originalPrice - price) / originalPrice) * 100)));
}

function normalizeStringArray(input: unknown, fallback: string[]): string[] {
  if (!Array.isArray(input)) return fallback;
  const cleaned = input.map((v) => String(v ?? '').trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : fallback;
}

function normalizeColors(
  input: unknown,
  fallback: Array<{ name: string; hex: string }> = [
    { name: 'Onyx Black', hex: '#111111' },
    { name: 'Pure White', hex: '#FFFFFF' },
  ]
): Array<{ name: string; hex: string }> {
  if (!Array.isArray(input) || input.length === 0) return fallback;
  const normalized = input
    .map((item) => {
      if (typeof item === 'string' && item.trim()) {
        return { name: item.trim(), hex: '#111111' };
      }
      if (item && typeof item === 'object') {
        const name = String((item as { name?: unknown }).name ?? '').trim();
        const hex = String((item as { hex?: unknown }).hex ?? '#111111').trim();
        if (name) return { name, hex: hex || '#111111' };
      }
      return null;
    })
    .filter((v): v is { name: string; hex: string } => Boolean(v));
  return normalized.length > 0 ? normalized : fallback;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials (SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY) are missing.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const category = String(body.category || '').trim();
    const price = Number(body.price);
    const rawOriginal = body.originalPrice !== undefined && body.originalPrice !== null && body.originalPrice !== ''
      ? Number(body.originalPrice)
      : undefined;
    const originalPrice = rawOriginal && Number.isFinite(rawOriginal) && rawOriginal > 0 ? rawOriginal : undefined;

    if (!name || !category) {
      return NextResponse.json({ error: 'Product name and category are required.' }, { status: 400 });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return NextResponse.json({ error: 'Selling price must be greater than ₹0.' }, { status: 400 });
    }

    const stockRaw = body.stock !== undefined ? Number(body.stock) : 0;
    const stock = Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.floor(stockRaw) : 0;

    let slug = slugifyName(String(body.slug || name));
    const { data: existingSlug } = await client
      .from('products')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const discountPercentage = computeDiscountPercentage(price, originalPrice);
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `prod-${Date.now()}`;

    const insertRow = {
      id,
      name,
      slug,
      category,
      price,
      original_price: originalPrice ?? null,
      discount_percentage: discountPercentage,
      stock,
      rating: Number(body.rating) || 0,
      review_count: Number(body.reviewCount) || 0,
      sizes: normalizeStringArray(body.sizes, ['S', 'M', 'L', 'XL']),
      colors: normalizeColors(body.colors),
      images: normalizeStringArray(body.images, [
        'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80',
      ]),
      description: String(body.description || ''),
      details: normalizeStringArray(body.details, []),
      fabric: String(body.fabric || body.fabricCare || ''),
      is_featured: Boolean(body.isFeatured),
      is_new: Boolean(body.isNew),
      is_best_seller: Boolean(body.isBestSeller),
      created_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from('products')
      .insert(insertRow)
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not create product in Supabase.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, product: productFromRow(data) }, { status: 201 });
  } catch (err) {
    console.error('[api/admin/products POST]', err);
    return NextResponse.json({ error: 'Invalid request body for product creation.' }, { status: 400 });
  }
}

async function handleUpdateProduct(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials (SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY) are missing.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Product id is required for update.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await client
      .from('products')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    }

    const nextPrice = body.price !== undefined ? Number(body.price) : Number(existing.price);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      return NextResponse.json({ error: 'Selling price must be greater than ₹0.' }, { status: 400 });
    }

    let nextOriginalPrice: number | null = existing.original_price != null ? Number(existing.original_price) : null;
    if (body.originalPrice !== undefined) {
      if (body.originalPrice === null || body.originalPrice === '' || Number(body.originalPrice) <= 0) {
        nextOriginalPrice = null;
      } else {
        const parsedOrig = Number(body.originalPrice);
        if (!Number.isFinite(parsedOrig)) {
          return NextResponse.json({ error: 'Invalid MRP / original price.' }, { status: 400 });
        }
        nextOriginalPrice = parsedOrig;
      }
    }

    const updates: Record<string, unknown> = {
      price: nextPrice,
      original_price: nextOriginalPrice,
      discount_percentage: computeDiscountPercentage(nextPrice, nextOriginalPrice),
    };

    if (body.name !== undefined) {
      const cleanName = String(body.name).trim();
      if (!cleanName) {
        return NextResponse.json({ error: 'Product name cannot be empty.' }, { status: 400 });
      }
      updates.name = cleanName;
    }
    if (body.category !== undefined) {
      const cleanCat = String(body.category).trim();
      if (!cleanCat) {
        return NextResponse.json({ error: 'Product category cannot be empty.' }, { status: 400 });
      }
      updates.category = cleanCat;
    }
    if (body.slug !== undefined && String(body.slug).trim()) {
      updates.slug = slugifyName(String(body.slug));
    }
    if (body.stock !== undefined) {
      const stockNum = Number(body.stock);
      if (!Number.isFinite(stockNum) || stockNum < 0) {
        return NextResponse.json({ error: 'Stock cannot be negative.' }, { status: 400 });
      }
      updates.stock = Math.floor(stockNum);
    }
    if (body.sizes !== undefined) {
      updates.sizes = normalizeStringArray(body.sizes, ['S', 'M', 'L', 'XL']);
    }
    if (body.colors !== undefined) {
      updates.colors = normalizeColors(body.colors);
    }
    if (body.images !== undefined) {
      updates.images = normalizeStringArray(body.images, [
        'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80',
      ]);
    }
    if (body.description !== undefined) updates.description = String(body.description);
    if (body.details !== undefined) updates.details = normalizeStringArray(body.details, []);
    if (body.fabric !== undefined) updates.fabric = String(body.fabric);
    else if (body.fabricCare !== undefined) updates.fabric = String(body.fabricCare);
    if (body.isFeatured !== undefined) updates.is_featured = Boolean(body.isFeatured);
    if (body.isNew !== undefined) updates.is_new = Boolean(body.isNew);
    if (body.isBestSeller !== undefined) updates.is_best_seller = Boolean(body.isBestSeller);

    const { data, error } = await client
      .from('products')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not update product in Supabase.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, product: productFromRow(data) });
  } catch (err) {
    console.error('[api/admin/products PUT/PATCH]', err);
    return NextResponse.json({ error: 'Invalid request body for product update.' }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  return handleUpdateProduct(req);
}

export async function PATCH(req: NextRequest) {
  return handleUpdateProduct(req);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminUser(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials (SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY) are missing.' },
      { status: 503 }
    );
  }

  let id = req.nextUrl.searchParams.get('id')?.trim() || '';
  if (!id) {
    try {
      const body = await req.json();
      id = String(body.id || '').trim();
    } catch {
      // ignore empty body
    }
  }

  if (!id) {
    return NextResponse.json({ error: 'Product id is required.' }, { status: 400 });
  }

  const { error } = await client.from('products').delete().eq('id', id);
  if (error) {
    return NextResponse.json(
      { error: error.message || 'Could not delete product from Supabase.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, id });
}
