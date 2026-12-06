import { SupabaseClient } from '@supabase/supabase-js';
import {
  CourierCode,
  CourierOptionQuote,
  DeliveryMethodCode,
  DeliveryPincode,
  DeliveryProvider,
  OrderItem,
  PickupEligibilityResult,
  PincodeCheckResult,
  PincodeVerificationStatus,
  ServerQuoteResult,
  ShippingSettings,
  SiteSettings,
  StoreLocation,
} from '@/types';
import {
  calculateHaversineDistanceKm,
  formatThresholdRuleLabel,
  isValidIndianPincode,
  isValidLatitude,
  isValidLongitude,
  matchesFreeShippingThreshold,
  normalizePincode,
} from '@/lib/geo';
import {
  deliveryPincodeFromRow,
  deliveryProviderFromRow,
  shippingSettingsFromRow,
  siteSettingsFromRow,
  storeLocationFromRow,
} from '@/lib/supabaseMappers';
import {
  createAnonOrUserClient,
  createServiceRoleClient,
  isSchemaMissingError,
} from './supabaseAdmin';

export const DEFAULT_PROVIDERS: DeliveryProvider[] = [
  {
    id: 'default-st',
    code: 'st_courier',
    name: 'ST Courier',
    displayName: 'ST Courier',
    description: 'Standard surface/air parcel dispatch booked manually through ST Courier.',
    isEnabled: true,
    defaultShippingCharge: 90,
    trackingUrlTemplate: null,
    officialTrackingPage: 'https://www.stcourier.com/',
    sortOrder: 1,
  },
  {
    id: 'default-professional',
    code: 'professional_courier',
    name: 'Professional Courier',
    displayName: 'The Professional Couriers',
    description: 'Domestic courier parcel dispatch booked manually through Professional Courier.',
    isEnabled: true,
    defaultShippingCharge: 100,
    trackingUrlTemplate: null,
    officialTrackingPage: 'https://www.tpcindia.com/',
    sortOrder: 2,
  },
  {
    id: 'default-india-post',
    code: 'india_post',
    name: 'India Post',
    displayName: 'India Post (Speed Post / Registered Parcel)',
    description: 'National postal parcel service booked manually at India Post.',
    isEnabled: true,
    defaultShippingCharge: 60,
    trackingUrlTemplate: null,
    officialTrackingPage: 'https://www.indiapost.gov.in/',
    sortOrder: 3,
  },
];

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  id: 'default',
  freeShippingEnabled: true,
  freeShippingThreshold: 1000,
  thresholdOperator: 'gt',
  applicableMethods: ['st_courier', 'professional_courier', 'india_post'],
  applyAfterDiscount: false,
  pickupEnabled: true,
  pickupRadiusKm: 5,
  unverifiedPincodePolicy: 'block',
};

export const DEFAULT_STORE_LOCATION: StoreLocation = {
  id: 'primary',
  code: 'primary',
  storeName: 'B2B MENSWEAR Store',
  address: '',
  city: '',
  state: '',
  pincode: '',
  latitude: null,
  longitude: null,
  pickupRadiusKm: 5,
  isActive: false,
  openingHours: '',
  pickupInstructions: 'Configure store address and GPS coordinates in Admin > Store Pickup.',
  contactPhone: '',
  contactEmail: '',
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'default',
  legalBusinessName: 'B2B MENSWEAR',
  brandName: 'B2B MENSWEAR',
  supportEmail: '',
  supportPhone: '',
  supportHours: '',
  registeredAddress: '',
  gstNumber: '',
  businessRegistrationNumber: '',
  returnWindowDays: null,
  cancellationWindowHours: null,
  refundProcessingDays: '',
  accentColor: '#E50914',
  heroBadge: 'NEW SEASON',
  heroTitle: 'STYLE THAT DEFINES YOU.',
  heroHighlightWord: 'DEFINES',
  heroSubtitle:
    'Discover precision-tailored menswear crafted from Supima cotton, Italian wool and Japanese denim.',
  heroPrimaryCtaText: 'Shop Now',
  heroPrimaryCtaLink: '/shop',
  heroSecondaryCtaText: 'Explore Collection',
  heroSecondaryCtaLink: '/categories',
  heroImageUrl:
    'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=1600&q=80',
  editorialAtelierBadge: 'Direct From Atelier',
  editorialAtelierText:
    'Eliminating traditional middleman markups so you experience bespoke-grade tailoring at fair prices.',
  editorialEyebrow: 'The B2B Difference',
  editorialTitle: 'Precision Engineering In Every Stitch',
  editorialSubtitle:
    'At B2B Mens Wear, we do not follow fleeting fads. We design enduring menswear silhouettes cut with architectural precision. Every button is hand-anchored, every seam is micro-finished, and every textile is tested for lifelong durability.',
};

export function getReadClient(): SupabaseClient | null {
  return createServiceRoleClient() || createAnonOrUserClient();
}

export async function loadShippingContext(options?: { includeAdminNotes?: boolean }): Promise<{
  providers: DeliveryProvider[];
  settings: ShippingSettings;
  primaryStore: StoreLocation;
  siteSettings: SiteSettings;
  migrationRequired: boolean;
}> {
  const client = getReadClient();
  if (!client) {
    return {
      providers: DEFAULT_PROVIDERS,
      settings: DEFAULT_SHIPPING_SETTINGS,
      primaryStore: DEFAULT_STORE_LOCATION,
      siteSettings: DEFAULT_SITE_SETTINGS,
      migrationRequired: false,
    };
  }

  let migrationRequired = false;

  const [providersRes, settingsRes, storeRes, siteRes] = await Promise.all([
    client.from('delivery_providers').select('*').order('sort_order', { ascending: true }),
    client.from('shipping_settings').select('*').eq('singleton_key', 'default').maybeSingle(),
    client.from('store_locations').select('*').order('created_at', { ascending: true }).limit(1).maybeSingle(),
    client.from('site_settings').select('*').eq('singleton_key', 'default').maybeSingle(),
  ]);

  let providers = DEFAULT_PROVIDERS;
  if (providersRes.error) {
    if (isSchemaMissingError(providersRes.error)) migrationRequired = true;
  } else if (Array.isArray(providersRes.data) && providersRes.data.length > 0) {
    providers = providersRes.data.map(deliveryProviderFromRow);
  }

  if (options?.includeAdminNotes && !migrationRequired) {
    const notesRes = await client.from('delivery_provider_notes').select('provider_id, admin_notes');
    if (!notesRes.error && Array.isArray(notesRes.data)) {
      const notesMap = new Map<string, string>(
        notesRes.data.map((r: { provider_id: string; admin_notes: string }) => [r.provider_id, r.admin_notes || ''])
      );
      providers = providers.map((p) => ({
        ...p,
        adminNotes: notesMap.get(p.id) ?? '',
      }));
    }
  }

  let settings = DEFAULT_SHIPPING_SETTINGS;
  if (settingsRes.error) {
    if (isSchemaMissingError(settingsRes.error)) migrationRequired = true;
  } else if (settingsRes.data) {
    settings = shippingSettingsFromRow(settingsRes.data);
  }

  let primaryStore = DEFAULT_STORE_LOCATION;
  if (storeRes.error) {
    if (isSchemaMissingError(storeRes.error)) migrationRequired = true;
  } else if (storeRes.data) {
    primaryStore = storeLocationFromRow(storeRes.data);
  }

  let siteSettings = DEFAULT_SITE_SETTINGS;
  if (siteRes.error) {
    if (isSchemaMissingError(siteRes.error)) migrationRequired = true;
  } else if (siteRes.data) {
    siteSettings = siteSettingsFromRow(siteRes.data);
  }

  return { providers, settings, primaryStore, siteSettings, migrationRequired };
}

export function computeCourierChargeForOrder(params: {
  baseCharge: number;
  providerCode: CourierCode;
  subtotal: number;
  discount: number;
  settings: ShippingSettings;
  couponCode?: string | null;
}): { finalCharge: number; freeShippingApplied: boolean } {
  const { baseCharge, providerCode, subtotal, settings } = params;

  if (!settings.freeShippingEnabled) {
    return { finalCharge: baseCharge, freeShippingApplied: false };
  }

  const eligibleMethod = settings.applicableMethods.includes(providerCode);
  if (!eligibleMethod) {
    return { finalCharge: baseCharge, freeShippingApplied: false };
  }

  const qualifyingAmount = Math.max(0, subtotal);

  const qualifies = matchesFreeShippingThreshold(
    qualifyingAmount,
    settings.freeShippingThreshold,
    settings.thresholdOperator
  );

  return {
    finalCharge: qualifies ? 0 : baseCharge,
    freeShippingApplied: qualifies,
  };
}

export async function checkPincodeAvailability(params: {
  pincode: string;
  subtotal?: number;
  discount?: number;
  couponCode?: string | null;
}): Promise<PincodeCheckResult & { migrationRequired?: boolean }> {
  const cleanPin = normalizePincode(params.pincode);
  if (!isValidIndianPincode(cleanPin)) {
    return {
      validFormat: false,
      pincode: cleanPin,
      foundInDatabase: false,
      isActive: false,
      city: '',
      state: '',
      overallStatus: 'not_verified',
      message: 'Please enter a valid 6-digit Indian PIN code (starting with digits 1-9).',
      couriers: [],
    };
  }

  const client = getReadClient();
  const { providers, settings, migrationRequired } = await loadShippingContext();
  const enabledProviders = providers.filter((p) => p.isEnabled);

  if (!client || migrationRequired) {
    return {
      validFormat: true,
      pincode: cleanPin,
      foundInDatabase: false,
      isActive: false,
      city: '',
      state: '',
      overallStatus: 'not_verified',
      message: migrationRequired
        ? 'PIN-code serviceability tables are not initialized in Supabase yet. Availability not verified.'
        : 'Availability not verified for this PIN code yet.',
      couriers: enabledProviders.map((p) => ({
        providerId: p.id,
        code: p.code,
        name: p.name,
        displayName: p.displayName,
        description: p.description,
        verificationStatus: 'not_verified',
        serviceable: false,
        baseCharge: p.defaultShippingCharge,
        finalCharge: p.defaultShippingCharge,
        freeShippingApplied: false,
        officialTrackingPage: p.officialTrackingPage,
        trackingUrlTemplate: p.trackingUrlTemplate,
      })),
      migrationRequired,
    };
  }

  const { data: pinRow, error: pinErr } = await client
    .from('delivery_pincodes')
    .select('*, pincode_courier_availability(*)')
    .eq('pincode', cleanPin)
    .maybeSingle();

  if (pinErr) {
    return {
      validFormat: true,
      pincode: cleanPin,
      foundInDatabase: false,
      isActive: false,
      city: '',
      state: '',
      overallStatus: 'not_verified',
      message: 'Could not verify PIN code serviceability right now.',
      couriers: [],
      migrationRequired: isSchemaMissingError(pinErr),
    };
  }

  if (!pinRow) {
    return {
      validFormat: true,
      pincode: cleanPin,
      foundInDatabase: false,
      isActive: false,
      city: '',
      state: '',
      overallStatus: 'not_verified',
      message: `Availability not verified for PIN ${cleanPin}. Please contact store support or use another serviceable PIN code.`,
      couriers: enabledProviders.map((p) => ({
        providerId: p.id,
        code: p.code,
        name: p.name,
        displayName: p.displayName,
        description: p.description,
        verificationStatus: 'not_verified',
        serviceable: false,
        baseCharge: p.defaultShippingCharge,
        finalCharge: p.defaultShippingCharge,
        freeShippingApplied: false,
        officialTrackingPage: p.officialTrackingPage,
        trackingUrlTemplate: p.trackingUrlTemplate,
      })),
    };
  }

  const parsedPin: DeliveryPincode = deliveryPincodeFromRow(pinRow);

  if (!parsedPin.isActive) {
    return {
      validFormat: true,
      pincode: cleanPin,
      foundInDatabase: true,
      isActive: false,
      city: parsedPin.city,
      state: parsedPin.state,
      overallStatus: 'not_serviceable',
      message: `PIN ${cleanPin}${parsedPin.city ? ` (${parsedPin.city})` : ''} is currently disabled / not serviceable.`,
      couriers: enabledProviders.map((p) => ({
        providerId: p.id,
        code: p.code,
        name: p.name,
        displayName: p.displayName,
        description: p.description,
        verificationStatus: 'not_serviceable',
        serviceable: false,
        baseCharge: p.defaultShippingCharge,
        finalCharge: p.defaultShippingCharge,
        freeShippingApplied: false,
        officialTrackingPage: p.officialTrackingPage,
        trackingUrlTemplate: p.trackingUrlTemplate,
      })),
    };
  }

  const subtotal = Math.max(0, Number(params.subtotal) || 0);
  const discount = Math.max(0, Number(params.discount) || 0);

  const couriers: CourierOptionQuote[] = enabledProviders.map((provider) => {
    const match = parsedPin.availability?.find((a) => a.providerId === provider.id);
    const verificationStatus: PincodeVerificationStatus = match?.verificationStatus ?? 'not_verified';
    const serviceable = verificationStatus === 'verified_available' && Boolean(match?.isServiceable);
    const baseCharge =
      match?.shippingCharge != null ? Number(match.shippingCharge) : Number(provider.defaultShippingCharge);

    const { finalCharge, freeShippingApplied } = computeCourierChargeForOrder({
      baseCharge,
      providerCode: provider.code,
      subtotal,
      discount,
      settings,
      couponCode: params.couponCode,
    });

    return {
      providerId: provider.id,
      code: provider.code,
      name: provider.name,
      displayName: provider.displayName,
      description: provider.description,
      verificationStatus,
      serviceable,
      baseCharge,
      finalCharge,
      freeShippingApplied,
      estimatedDays: match?.estimatedDays ?? null,
      officialTrackingPage: provider.officialTrackingPage,
      trackingUrlTemplate: provider.trackingUrlTemplate,
    };
  });

  const anyVerified = couriers.some((c) => c.serviceable);
  const allNotServiceable = couriers.length > 0 && couriers.every((c) => c.verificationStatus === 'not_serviceable');

  const overallStatus: PincodeVerificationStatus = anyVerified
    ? 'verified_available'
    : allNotServiceable
    ? 'not_serviceable'
    : 'not_verified';

  const message = anyVerified
    ? `Verified delivery available to PIN ${cleanPin}${parsedPin.city ? ` (${parsedPin.city}, ${parsedPin.state})` : ''}.`
    : overallStatus === 'not_serviceable'
    ? `Sorry, courier delivery is not serviceable for PIN ${cleanPin}.`
    : `Courier availability for PIN ${cleanPin} is not verified yet.`;

  return {
    validFormat: true,
    pincode: cleanPin,
    foundInDatabase: true,
    isActive: true,
    city: parsedPin.city,
    state: parsedPin.state,
    overallStatus,
    message,
    couriers,
  };
}

export async function evaluateLocalPickupEligibility(params: {
  latitude?: number | null;
  longitude?: number | null;
}): Promise<PickupEligibilityResult> {
  const { settings, primaryStore } = await loadShippingContext();
  const effectiveRadiusKm =
    primaryStore.pickupRadiusKm > 0 ? primaryStore.pickupRadiusKm : settings.pickupRadiusKm || 5;

  if (!settings.pickupEnabled || !primaryStore.isActive) {
    return {
      eligible: false,
      reason: 'In-Store Self Collection is currently disabled by store administration.',
      distanceKm: null,
      radiusKm: effectiveRadiusKm,
      store: primaryStore,
      requiresLocationPermission: false,
    };
  }

  if (!isValidLatitude(primaryStore.latitude) || !isValidLongitude(primaryStore.longitude)) {
    return {
      eligible: false,
      reason: 'Store collection coordinates have not been configured in Admin yet.',
      distanceKm: null,
      radiusKm: effectiveRadiusKm,
      store: primaryStore,
      requiresLocationPermission: false,
    };
  }

  if (!isValidLatitude(params.latitude) || !isValidLongitude(params.longitude)) {
    return {
      eligible: false,
      reason: `Allow browser location access to verify if you are within ${effectiveRadiusKm} KM for In-Store Self Collection.`,
      distanceKm: null,
      radiusKm: effectiveRadiusKm,
      store: primaryStore,
      requiresLocationPermission: true,
    };
  }

  const distanceKm = calculateHaversineDistanceKm(
    params.latitude,
    params.longitude,
    primaryStore.latitude,
    primaryStore.longitude
  );

  const eligible = distanceKm <= effectiveRadiusKm;

  return {
    eligible,
    reason: eligible
      ? `You are ${distanceKm} KM from ${primaryStore.storeName} (within ${effectiveRadiusKm} KM) — In-Store Self Collection is available!`
      : `You are ${distanceKm} KM away, outside our ${effectiveRadiusKm} KM In-Store Self Collection radius. Please choose a courier delivery method.`,
    distanceKm,
    radiusKm: effectiveRadiusKm,
    store: primaryStore,
    requiresLocationPermission: false,
  };
}

/**
 * Authoritative server-side order quote calculator.
 * Fetches live product prices, stock, coupons, PIN serviceability, pickup Haversine eligibility,
 * and free-shipping rules directly from Supabase — NEVER trusts client totals or shipping fees.
 */
export async function calculateAuthoritativeOrderQuote(params: {
  client: SupabaseClient;
  items: Array<{ productId: string; size: string; color: string; quantity: number }>;
  couponCode?: string | null;
  deliveryMethodCode: DeliveryMethodCode;
  pincode?: string;
  customerLatitude?: number | null;
  customerLongitude?: number | null;
}): Promise<{ ok: true; quote: ServerQuoteResult } | { ok: false; status: number; error: string }> {
  const { client, items, couponCode, deliveryMethodCode } = params;

  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, status: 400, error: 'Your cart is empty.' };
  }

  const uniqueProductIds = Array.from(new Set(items.map((i) => String(i.productId || '').trim()).filter(Boolean)));
  if (uniqueProductIds.length === 0) {
    return { ok: false, status: 400, error: 'Invalid cart items provided.' };
  }

  const { data: dbProducts, error: prodErr } = await client
    .from('products')
    .select('id, name, price, images, stock, sizes, colors')
    .in('id', uniqueProductIds);

  if (prodErr) {
    return { ok: false, status: 500, error: 'Failed to validate product catalog on the server.' };
  }

  const productMap = new Map<string, any>((dbProducts || []).map((p: any) => [p.id, p]));
  const requestedQtyByProduct = new Map<string, number>();
  const verifiedItems: OrderItem[] = [];
  let subtotal = 0;

  for (const rawItem of items) {
    const qty = Math.floor(Number(rawItem.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, status: 400, error: 'Item quantities must be positive whole numbers.' };
    }

    const dbProd = productMap.get(rawItem.productId);
    if (!dbProd) {
      return { ok: false, status: 404, error: `Product "${rawItem.productId}" is no longer available.` };
    }

    const cumulativeQty = (requestedQtyByProduct.get(dbProd.id) || 0) + qty;
    requestedQtyByProduct.set(dbProd.id, cumulativeQty);

    const availableStock = Number(dbProd.stock) || 0;
    if (availableStock < cumulativeQty) {
      return {
        ok: false,
        status: 409,
        error: `Insufficient stock for "${dbProd.name}". Only ${availableStock} unit(s) available.`,
      };
    }

    const unitPrice = Number(dbProd.price) || 0;
    subtotal += unitPrice * qty;

    const firstImg = Array.isArray(dbProd.images) && dbProd.images[0] ? String(dbProd.images[0]) : '';
    verifiedItems.push({
      productId: dbProd.id,
      name: dbProd.name,
      price: unitPrice,
      image: firstImg,
      size: String(rawItem.size || 'Standard'),
      color: String(rawItem.color || 'Standard'),
      quantity: qty,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;

  const discount = 0;
  const validatedCouponCode: string | null = null;
  void couponCode;

  const { settings } = await loadShippingContext();
  const freeShippingRuleSummary = settings.freeShippingEnabled
    ? formatThresholdRuleLabel(settings.freeShippingThreshold, settings.thresholdOperator)
    : 'Free courier shipping disabled';

  if (deliveryMethodCode === 'local_pickup') {
    const pickupCheck = await evaluateLocalPickupEligibility({
      latitude: params.customerLatitude,
      longitude: params.customerLongitude,
    });

    if (!pickupCheck.eligible || !pickupCheck.store) {
      return {
        ok: false,
        status: 400,
        error: pickupCheck.reason || 'In-Store Self Collection is not eligible for your location.',
      };
    }

    const tax = 0; // Taxes are included in garment pricing unless itemized GST is configured
    const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    return {
      ok: true,
      quote: {
        items: verifiedItems,
        subtotal,
        discount,
        couponCode: validatedCouponCode,
        shippingFee: 0,
        baseShippingFee: 0,
        freeShippingApplied: true,
        freeShippingRuleSummary: 'In-Store Self Collection (Customer collects at store)',
        tax,
        total,
        deliveryMethodCode: 'local_pickup',
        deliveryMethodName: `In-Store Self Collection — ${pickupCheck.store.storeName}`,
        deliverySnapshot: {
          methodCode: 'local_pickup',
          methodName: `In-Store Self Collection — ${pickupCheck.store.storeName}`,
          pincode: params.pincode ? normalizePincode(params.pincode) : pickupCheck.store.pincode,
          baseCharge: 0,
          appliedCharge: 0,
          freeShippingApplied: true,
          freeShippingRuleSummary: 'In-Store Self Collection within configured store radius (collect in person)',
          courierCostBorneByStore: false,
          pickupStoreId: pickupCheck.store.id,
          pickupStoreName: pickupCheck.store.storeName,
          pickupAddress: [pickupCheck.store.address, pickupCheck.store.city, pickupCheck.store.state]
            .filter(Boolean)
            .join(', '),
          distanceKm: pickupCheck.distanceKm ?? undefined,
          estimatedDays: 'Same day / Ready for pickup once confirmed',
        },
      },
    };
  }

  // Courier Delivery Method Validation
  const cleanPin = normalizePincode(params.pincode);
  if (!isValidIndianPincode(cleanPin)) {
    return {
      ok: false,
      status: 400,
      error: 'A valid 6-digit Indian PIN code is required for courier delivery.',
    };
  }

  const pinCheck = await checkPincodeAvailability({
    pincode: cleanPin,
    subtotal,
    discount,
    couponCode: validatedCouponCode,
  });

  const selectedCourier = pinCheck.couriers.find((c) => c.code === deliveryMethodCode);
  if (!selectedCourier) {
    return {
      ok: false,
      status: 400,
      error: `Selected courier "${deliveryMethodCode}" is unavailable or disabled.`,
    };
  }

  if (!selectedCourier.serviceable) {
    return {
      ok: false,
      status: 400,
      error:
        selectedCourier.verificationStatus === 'not_serviceable'
          ? `${selectedCourier.displayName} does not service PIN code ${cleanPin}.`
          : `${selectedCourier.displayName} availability is not verified for PIN code ${cleanPin}.`,
    };
  }

  const tax = 0; // Storefront prices match PRODUCT SUBTOTAL - DISCOUNTS + SHIPPING CHARGE = FINAL PAYMENT AMOUNT
  const shippingFee = Math.round(selectedCourier.finalCharge * 100) / 100;
  const total = Math.max(0, Math.round((subtotal - discount + shippingFee) * 100) / 100);

  return {
    ok: true,
    quote: {
      items: verifiedItems,
      subtotal,
      discount,
      couponCode: validatedCouponCode,
      shippingFee,
      baseShippingFee: selectedCourier.baseCharge,
      freeShippingApplied: selectedCourier.freeShippingApplied,
      freeShippingRuleSummary,
      tax,
      total,
      deliveryMethodCode,
      deliveryMethodName: selectedCourier.displayName,
      deliverySnapshot: {
        methodCode: deliveryMethodCode,
        methodName: selectedCourier.displayName,
        pincode: cleanPin,
        verificationStatus: selectedCourier.verificationStatus,
        baseCharge: selectedCourier.baseCharge,
        appliedCharge: shippingFee,
        freeShippingApplied: selectedCourier.freeShippingApplied,
        freeShippingRuleSummary,
        courierCostBorneByStore: selectedCourier.freeShippingApplied && selectedCourier.baseCharge > 0,
        estimatedDays: selectedCourier.estimatedDays || 'Manually booked after order confirmation',
      },
    },
  };
}

/**
 * Parses CSV lines for bulk PIN code & courier availability import.
 * Supports headers:
 * pincode,city,state,is_active,st_courier_status,st_courier_charge,professional_courier_status,professional_courier_charge,india_post_status,india_post_charge
 */
export interface ParsedCsvPincodeRow {
  pincode: string;
  city: string;
  state: string;
  isActive: boolean;
  providers: Record<
    CourierCode,
    {
      verificationStatus: PincodeVerificationStatus;
      shippingCharge: number | null;
    }
  >;
}

function normalizeStatusToken(val: string | undefined): PincodeVerificationStatus {
  const clean = (val || '').trim().toLowerCase();
  if (
    clean === 'verified_available' ||
    clean === 'available' ||
    clean === 'verified' ||
    clean === 'yes' ||
    clean === 'true' ||
    clean === '1'
  ) {
    return 'verified_available';
  }
  if (
    clean === 'not_serviceable' ||
    clean === 'unavailable' ||
    clean === 'no' ||
    clean === 'false' ||
    clean === '0'
  ) {
    return 'not_serviceable';
  }
  return 'not_verified';
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parsePincodesCsv(csvText: string): {
  validRows: ParsedCsvPincodeRow[];
  errors: Array<{ line: number; message: string }>;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { validRows: [], errors: [{ line: 1, message: 'CSV file is empty.' }] };
  }

  const headerCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  const hasHeader = headerCells.includes('pincode') || headerCells.includes('pin') || headerCells.includes('pin_code');
  const startIdx = hasHeader ? 1 : 0;

  const colIndex = (aliases: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    for (const a of aliases) {
      const idx = headerCells.indexOf(a);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idxPin = colIndex(['pincode', 'pin_code', 'pin'], 0);
  const idxCity = colIndex(['city', 'district', 'town'], 1);
  const idxState = colIndex(['state'], 2);
  const idxActive = colIndex(['is_active', 'active', 'enabled'], 3);
  const idxStStatus = colIndex(['st_courier_status', 'st_courier', 'st_status'], 4);
  const idxStCharge = colIndex(['st_courier_charge', 'st_charge'], 5);
  const idxProfStatus = colIndex(['professional_courier_status', 'professional_courier', 'professional_status'], 6);
  const idxProfCharge = colIndex(['professional_courier_charge', 'professional_charge'], 7);
  const idxPostStatus = colIndex(['india_post_status', 'india_post', 'post_status'], 8);
  const idxPostCharge = colIndex(['india_post_charge', 'post_charge'], 9);

  const validRows: ParsedCsvPincodeRow[] = [];
  const errors: Array<{ line: number; message: string }> = [];

  const parseCharge = (raw: string | undefined): number | null => {
    const clean = (raw || '').trim();
    if (!clean) return null;
    const num = Number(clean);
    return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
  };

  for (let i = startIdx; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const rawPin = idxPin >= 0 ? cells[idxPin] : '';
    const pin = normalizePincode(rawPin);

    if (!isValidIndianPincode(pin)) {
      errors.push({ line: i + 1, message: `Invalid 6-digit Indian PIN code: "${rawPin || ''}"` });
      continue;
    }

    const activeRaw = idxActive >= 0 ? (cells[idxActive] || '').toLowerCase() : 'true';
    const isActive = activeRaw === '' ? true : !['false', '0', 'no', 'disabled'].includes(activeRaw);

    validRows.push({
      pincode: pin,
      city: idxCity >= 0 ? cells[idxCity] || '' : '',
      state: idxState >= 0 ? cells[idxState] || '' : '',
      isActive,
      providers: {
        st_courier: {
          verificationStatus: normalizeStatusToken(idxStStatus >= 0 ? cells[idxStStatus] : undefined),
          shippingCharge: parseCharge(idxStCharge >= 0 ? cells[idxStCharge] : undefined),
        },
        professional_courier: {
          verificationStatus: normalizeStatusToken(idxProfStatus >= 0 ? cells[idxProfStatus] : undefined),
          shippingCharge: parseCharge(idxProfCharge >= 0 ? cells[idxProfCharge] : undefined),
        },
        india_post: {
          verificationStatus: normalizeStatusToken(idxPostStatus >= 0 ? cells[idxPostStatus] : undefined),
          shippingCharge: parseCharge(idxPostCharge >= 0 ? cells[idxPostCharge] : undefined),
        },
      },
    });
  }

  return { validRows, errors };
}
