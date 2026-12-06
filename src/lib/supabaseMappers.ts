import {
  Product,
  Category,
  Coupon,
  ProductReview,
  ReviewStatus,
  Banner,
  Order,
  DeliveryProvider,
  DeliveryPincode,
  PincodeCourierAvailability,
  StoreLocation,
  ShippingSettings,
  SiteSettings,
  Shipment,
  ShipmentEvent,
} from '@/types';

type Row = Record<string, any>;

export const productFromRow = (row: Row): Product => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  description: row.description ?? '',
  details: Array.isArray(row.details) ? row.details : [],
  fabric: row.fabric ?? '',
  category: row.category ?? '',
  price: Number(row.price) || 0,
  originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
  discountPercentage: row.discount_percentage ?? 0,
  isNew: row.is_new ?? false,
  isBestSeller: row.is_best_seller ?? false,
  isFeatured: row.is_featured ?? false,
  images: Array.isArray(row.images) ? row.images : [],
  sizes: Array.isArray(row.sizes) ? row.sizes : [],
  colors: Array.isArray(row.colors) ? row.colors : [],
  stock: row.stock ?? 0,
  rating: row.rating != null ? Number(row.rating) : 0,
  reviewCount: row.review_count ?? 0,
  createdAt: row.created_at ? String(row.created_at).split('T')[0] : '',
});

export const productToRow = (p: Partial<Product> & { id?: string }): Row => {
  const row: Row = {};
  if (p.id !== undefined) row.id = p.id;
  if (p.name !== undefined) row.name = p.name;
  if (p.slug !== undefined) row.slug = p.slug;
  if (p.description !== undefined) row.description = p.description;
  if (p.details !== undefined) row.details = p.details;
  if (p.fabric !== undefined) row.fabric = p.fabric;
  if (p.category !== undefined) row.category = p.category;
  if (p.price !== undefined) row.price = p.price;
  if (p.originalPrice !== undefined) row.original_price = p.originalPrice;
  if (p.discountPercentage !== undefined) row.discount_percentage = p.discountPercentage;
  if (p.isNew !== undefined) row.is_new = p.isNew;
  if (p.isBestSeller !== undefined) row.is_best_seller = p.isBestSeller;
  if (p.isFeatured !== undefined) row.is_featured = p.isFeatured;
  if (p.images !== undefined) row.images = p.images;
  if (p.sizes !== undefined) row.sizes = p.sizes;
  if (p.colors !== undefined) row.colors = p.colors;
  if (p.stock !== undefined) row.stock = p.stock;
  if (p.rating !== undefined) row.rating = p.rating;
  if (p.reviewCount !== undefined) row.review_count = p.reviewCount;
  return row;
};

export const categoryFromRow = (row: Row): Category => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  description: row.description ?? '',
  image: row.image ?? '',
  itemCount: row.item_count ?? 0,
  featured: row.featured ?? false,
  isActive: row.is_active ?? true,
});

export const categoryToRow = (c: Partial<Category> & { id?: string }): Row => {
  const row: Row = {};
  if (c.id !== undefined) row.id = c.id;
  if (c.name !== undefined) row.name = c.name;
  if (c.slug !== undefined) row.slug = c.slug;
  if (c.description !== undefined) row.description = c.description;
  if (c.image !== undefined) row.image = c.image;
  if (c.itemCount !== undefined) row.item_count = c.itemCount;
  if (c.featured !== undefined) row.featured = c.featured;
  if (c.isActive !== undefined) row.is_active = c.isActive;
  return row;
};

export const couponFromRow = (row: Row): Coupon => ({
  code: row.code,
  discountType: row.discount_type,
  discountValue: Number(row.discount_value),
  minSpend: Number(row.min_spend) || 0,
  description: row.description ?? '',
  expiryDate: row.expiry_date ?? '',
  isActive: row.is_active ?? true,
});

export const couponToRow = (c: Coupon): Row => ({
  code: c.code,
  discount_type: c.discountType,
  discount_value: c.discountValue,
  min_spend: c.minSpend,
  description: c.description,
  expiry_date: c.expiryDate,
  is_active: c.isActive,
});

export const reviewFromRow = (row: Row): ProductReview => ({
  id: row.id,
  productId: row.product_id,
  userId: row.user_id ?? undefined,
  userName: row.user_name,
  rating: Number(row.rating),
  title: row.title ?? '',
  comment: row.comment ?? '',
  verifiedPurchase: row.verified_purchase ?? false,
  status:
    row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending',
  reviewedAt: row.reviewed_at ? String(row.reviewed_at).split('T')[0] : undefined,
  reviewedBy: row.reviewed_by ?? undefined,
  adminNote: row.admin_note ?? undefined,
  createdAt: row.created_at ? String(row.created_at).split('T')[0] : '',
});

export const reviewToRow = (
  r: Omit<ProductReview, 'id' | 'createdAt' | 'status'> & {
    id?: string;
    status?: ReviewStatus;
  }
): Row => ({
  ...(r.id ? { id: r.id } : {}),
  product_id: r.productId,
  ...(r.userId ? { user_id: r.userId } : {}),
  user_name: r.userName,
  rating: r.rating,
  title: r.title,
  comment: r.comment,
  verified_purchase: r.verifiedPurchase,
  status: r.status ?? 'pending',
});

export const bannerFromRow = (row: Row): Banner => ({
  id: row.id,
  title: row.title ?? '',
  subtitle: row.subtitle ?? '',
  ctaText: row.cta_text ?? '',
  ctaLink: row.cta_link ?? '',
  image: row.image ?? '',
  badge: row.badge ?? undefined,
  isActive: row.is_active ?? true,
});

export const bannerToRow = (b: Partial<Banner> & { id?: string }): Row => {
  const row: Row = {};
  if (b.id !== undefined) row.id = b.id;
  if (b.title !== undefined) row.title = b.title;
  if (b.subtitle !== undefined) row.subtitle = b.subtitle;
  if (b.ctaText !== undefined) row.cta_text = b.ctaText;
  if (b.ctaLink !== undefined) row.cta_link = b.ctaLink;
  if (b.image !== undefined) row.image = b.image;
  if (b.badge !== undefined) row.badge = b.badge;
  if (b.isActive !== undefined) row.is_active = b.isActive;
  return row;
};

export const orderFromRow = (row: Row): Order => {
  const rawShipment = Array.isArray(row.shipments) ? row.shipments[0] : row.shipments || row.shipment;
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id ?? null,
    createdAt: row.created_at ?? '',
    customer: row.customer ?? { name: '', email: '', phone: '' },
    shippingAddress: row.shipping_address,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    discount: Number(row.discount) || 0,
    couponCode: row.coupon_code ?? undefined,
    shippingFee: Number(row.shipping_fee) || 0,
    tax: Number(row.tax) || 0,
    total: Number(row.total) || 0,
    paymentMethod: row.payment_method ?? 'cod',
    paymentStatus: row.payment_status ?? 'pending',
    paymentId: row.payment_id ?? undefined,
    paymentProvider: row.payment_provider ?? null,
    gatewayOrderId: row.gateway_order_id ?? null,
    orderStatus: row.order_status ?? 'Processing',
    trackingNumber: row.tracking_number ?? '',
    estimatedDelivery: row.estimated_delivery ?? '',
    deliveryMethodCode: row.delivery_method_code ?? 'st_courier',
    deliveryMethodName: row.delivery_method_name ?? '',
    deliverySnapshot: row.delivery_snapshot ?? undefined,
    shippingPincode: row.shipping_pincode ?? row.shipping_address?.pincode ?? undefined,
    pickupStoreId: row.pickup_store_id ?? null,
    pickupDistanceKm: row.pickup_distance_km != null ? Number(row.pickup_distance_km) : null,
    callConfirmationRequested: row.call_confirmation_requested ?? true,
    returnReason: row.return_reason ?? '',
    returnRequestedAt: row.return_requested_at ?? null,
    returnStatus: row.return_status ?? '',
    returnPhotos: Array.isArray(row.return_photos) ? row.return_photos : [],
    returnDeliveryMode: row.return_delivery_mode ?? '',
    returnCourierName: row.return_courier_name ?? '',
    returnTrackingNumber: row.return_tracking_number ?? '',
    returnCourierNotes: row.return_courier_notes ?? '',
    returnAdminNote: row.return_admin_note ?? '',
    returnApprovedAt: row.return_approved_at ?? null,
    returnReceivedAt: row.return_received_at ?? null,
    refundId: row.refund_id ?? '',
    refundStatus: row.refund_status ?? '',
    refundMethod: row.refund_method ?? '',
    refundReference: row.refund_reference ?? '',
    refundAmount: row.refund_amount != null ? Number(row.refund_amount) : null,
    refundReason: row.refund_reason ?? '',
    refundedAt: row.refunded_at ?? null,
    shipment: rawShipment ? shipmentFromRow(rawShipment) : undefined,
  };
};

export const orderToRow = (o: Order): Row => ({
  id: o.id,
  order_number: o.orderNumber,
  user_id: o.userId ?? null,
  customer: o.customer,
  shipping_address: o.shippingAddress,
  items: o.items,
  subtotal: o.subtotal,
  discount: o.discount,
  coupon_code: o.couponCode ?? null,
  shipping_fee: o.shippingFee,
  tax: o.tax,
  total: o.total,
  payment_method: o.paymentMethod,
  payment_status: o.paymentStatus,
  payment_id: o.paymentId ?? null,
  payment_provider: o.paymentProvider ?? null,
  gateway_order_id: o.gatewayOrderId ?? null,
  order_status: o.orderStatus,
  tracking_number: o.trackingNumber ?? '',
  estimated_delivery: o.estimatedDelivery ?? '',
  delivery_method_code: o.deliveryMethodCode ?? 'st_courier',
  delivery_method_name: o.deliveryMethodName ?? '',
  delivery_snapshot: o.deliverySnapshot ?? {},
  shipping_pincode: o.shippingPincode ?? o.shippingAddress?.pincode ?? null,
  pickup_store_id: o.pickupStoreId ?? null,
  pickup_distance_km: o.pickupDistanceKm ?? null,
  call_confirmation_requested: o.callConfirmationRequested ?? true,
  return_reason: o.returnReason ?? '',
  return_requested_at: o.returnRequestedAt ?? null,
  return_status: o.returnStatus ?? '',
  return_photos: o.returnPhotos ?? [],
  return_delivery_mode: o.returnDeliveryMode ?? '',
  return_courier_name: o.returnCourierName ?? '',
  return_tracking_number: o.returnTrackingNumber ?? '',
  return_courier_notes: o.returnCourierNotes ?? '',
  return_admin_note: o.returnAdminNote ?? '',
  return_approved_at: o.returnApprovedAt ?? null,
  return_received_at: o.returnReceivedAt ?? null,
  refund_id: o.refundId ?? '',
  refund_status: o.refundStatus ?? '',
  refund_method: o.refundMethod ?? '',
  refund_reference: o.refundReference ?? '',
  refund_amount: o.refundAmount ?? null,
  refund_reason: o.refundReason ?? '',
  refunded_at: o.refundedAt ?? null,
  created_at: o.createdAt,
});

export const deliveryProviderFromRow = (row: Row): DeliveryProvider => ({
  id: row.id,
  code: row.code,
  name: row.name,
  displayName: row.display_name || row.name,
  description: row.description ?? '',
  isEnabled: Boolean(row.is_enabled),
  defaultShippingCharge: Number(row.default_shipping_charge) || 0,
  trackingUrlTemplate: row.tracking_url_template ?? null,
  officialTrackingPage: row.official_tracking_page ?? null,
  adminNotes: row.admin_notes ?? undefined,
  sortOrder: Number(row.sort_order) || 0,
});

export const pincodeAvailabilityFromRow = (row: Row): PincodeCourierAvailability => ({
  id: row.id,
  pincodeId: row.pincode_id,
  providerId: row.provider_id,
  providerCode: row.delivery_providers?.code ?? row.provider_code ?? undefined,
  providerName: row.delivery_providers?.display_name ?? row.delivery_providers?.name ?? row.provider_name ?? undefined,
  verificationStatus: row.verification_status ?? 'not_verified',
  isServiceable: Boolean(row.is_serviceable),
  shippingCharge: row.shipping_charge != null ? Number(row.shipping_charge) : null,
  estimatedDays: row.estimated_days ?? null,
});

export const deliveryPincodeFromRow = (row: Row): DeliveryPincode => ({
  id: row.id,
  pincode: String(row.pincode ?? ''),
  city: row.city ?? '',
  state: row.state ?? '',
  isActive: Boolean(row.is_active),
  createdAt: row.created_at ?? undefined,
  updatedAt: row.updated_at ?? undefined,
  availability: Array.isArray(row.pincode_courier_availability)
    ? row.pincode_courier_availability.map(pincodeAvailabilityFromRow)
    : undefined,
});

export const storeLocationFromRow = (row: Row): StoreLocation => ({
  id: row.id,
  code: row.code ?? 'primary',
  storeName: row.store_name ?? '',
  address: row.address ?? '',
  city: row.city ?? '',
  state: row.state ?? '',
  pincode: row.pincode ?? '',
  latitude: row.latitude != null ? Number(row.latitude) : null,
  longitude: row.longitude != null ? Number(row.longitude) : null,
  pickupRadiusKm: row.pickup_radius_km != null ? Number(row.pickup_radius_km) : 5,
  isActive: Boolean(row.is_active),
  openingHours: row.opening_hours ?? '',
  pickupInstructions: row.pickup_instructions ?? '',
  contactPhone: row.contact_phone ?? '',
  contactEmail: row.contact_email ?? '',
});

export const shippingSettingsFromRow = (row: Row): ShippingSettings => ({
  id: row.id,
  freeShippingEnabled: row.free_shipping_enabled ?? true,
  freeShippingThreshold: row.free_shipping_threshold != null ? Number(row.free_shipping_threshold) : 1000,
  thresholdOperator: row.threshold_operator === 'gte' ? 'gte' : 'gt',
  applicableMethods: Array.isArray(row.applicable_methods)
    ? row.applicable_methods
    : ['st_courier', 'professional_courier', 'india_post'],
  applyAfterDiscount: Boolean(row.apply_after_discount),
  pickupEnabled: row.pickup_enabled ?? true,
  pickupRadiusKm: row.pickup_radius_km != null ? Number(row.pickup_radius_km) : 5,
  unverifiedPincodePolicy: row.unverified_pincode_policy === 'admin_manual_review' ? 'admin_manual_review' : 'block',
});

export const siteSettingsFromRow = (row: Row): SiteSettings => ({
  id: row.id,
  legalBusinessName: row.legal_business_name ?? 'B2B MENSWEAR',
  brandName: row.brand_name ?? 'B2B MENSWEAR',
  supportEmail: row.support_email ?? '',
  supportPhone: row.support_phone ?? '',
  supportHours: row.support_hours ?? '',
  registeredAddress: row.registered_address ?? '',
  gstNumber: row.gst_number ?? '',
  businessRegistrationNumber: row.business_registration_number ?? '',
  returnWindowDays: row.return_window_days != null ? Number(row.return_window_days) : null,
  cancellationWindowHours: row.cancellation_window_hours != null ? Number(row.cancellation_window_hours) : null,
  refundProcessingDays: row.refund_processing_days ?? '',
  accentColor: row.accent_color ?? '#E50914',
  heroBadge: row.hero_badge ?? 'NEW SEASON',
  heroTitle: row.hero_title ?? 'STYLE THAT DEFINES YOU.',
  heroHighlightWord: row.hero_highlight_word ?? 'DEFINES',
  heroSubtitle:
    row.hero_subtitle ??
    'Discover precision-tailored menswear crafted from Supima cotton, Italian wool and Japanese denim.',
  heroPrimaryCtaText: row.hero_primary_cta_text ?? 'Shop Now',
  heroPrimaryCtaLink: row.hero_primary_cta_link ?? '/shop',
  heroSecondaryCtaText: row.hero_secondary_cta_text ?? 'Explore Collection',
  heroSecondaryCtaLink: row.hero_secondary_cta_link ?? '/categories',
  heroImageUrl:
    row.hero_image_url ??
    'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=1600&q=80',
  editorialAtelierBadge: row.editorial_atelier_badge ?? 'Direct From Atelier',
  editorialAtelierText:
    row.editorial_atelier_text ??
    'Eliminating traditional middleman markups so you experience bespoke-grade tailoring at fair prices.',
  editorialEyebrow: row.editorial_eyebrow ?? 'The B2B Difference',
  editorialTitle: row.editorial_title ?? 'Precision Engineering In Every Stitch',
  editorialSubtitle:
    row.editorial_subtitle ??
    'At B2B Mens Wear, we do not follow fleeting fads. We design enduring menswear silhouettes cut with architectural precision. Every button is hand-anchored, every seam is micro-finished, and every textile is tested for lifelong durability.',
});

export const shipmentEventFromRow = (row: Row): ShipmentEvent => ({
  id: row.id,
  shipmentId: row.shipment_id,
  status: row.status,
  description: row.description ?? '',
  location: row.location ?? '',
  createdAt: row.created_at ?? '',
});

export const shipmentFromRow = (row: Row): Shipment => ({
  id: row.id,
  orderId: row.order_id,
  providerId: row.provider_id ?? null,
  providerCode: row.provider_code ?? null,
  providerName: row.provider_name ?? '',
  trackingNumber: row.tracking_number ?? '',
  trackingUrl: row.tracking_url ?? '',
  shipmentStatus: row.shipment_status ?? 'Not Booked',
  bookingDate: row.booking_date ?? null,
  courierNotes: row.courier_notes ?? '',
  shippedAt: row.shipped_at ?? null,
  deliveredAt: row.delivered_at ?? null,
  updatedAt: row.updated_at ?? undefined,
  events: Array.isArray(row.shipment_events)
    ? row.shipment_events
        .map(shipmentEventFromRow)
        .sort((a: ShipmentEvent, b: ShipmentEvent) => b.createdAt.localeCompare(a.createdAt))
    : undefined,
});
