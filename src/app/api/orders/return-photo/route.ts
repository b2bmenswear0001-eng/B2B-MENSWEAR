import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { createServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { enforceRateLimit } from '@/lib/server/rateLimit';

export const dynamic = 'force-dynamic';

const PRODUCT_IMAGES_BUCKET = 'product-images';
const MAX_BYTES = 5 * 1024 * 1024;

function detectVerifiedImageFormat(
  bytes: Uint8Array
): { ext: string; mime: string } | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  // AVIF / HEIF: ....ftypavif or ....ftypavis
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') {
      return { ext: 'avif', mime: 'image/avif' };
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error || 'Please sign in first.' }, { status: 401 });
  }

  const rateLimited = enforceRateLimit(req, 'return_photo', 15, 10 * 60 * 1000, auth.user.id);
  if (rateLimited) return rateLimited;

  const client = createServiceRoleClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Supabase service credentials are missing on the server.' },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: 'Photo size must be under 5 MB.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const verifiedFormat = detectVerifiedImageFormat(bytes);
    if (!verifiedFormat) {
      return NextResponse.json(
        { error: 'Invalid image file signature. Only real JPG, PNG, WebP, GIF, or AVIF images are allowed.' },
        { status: 400 }
      );
    }

    const path = `returns/${auth.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${verifiedFormat.ext}`;

    const { error: uploadErr } = await client.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(path, bytes, {
        contentType: verifiedFormat.mime,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: uploadErr.message || 'Could not upload photo.' },
        { status: 500 }
      );
    }

    const { data } = client.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);
    return NextResponse.json({ ok: true, url: data.publicUrl });
  } catch (err) {
    console.error('[api/orders/return-photo POST]', err);
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 });
  }
}
