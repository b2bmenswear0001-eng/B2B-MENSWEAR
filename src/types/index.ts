export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  details: string[];
  fabric: string;
  category: string; // matches Category slug or name
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  isNew?: boolean;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  images: string[];
  sizes: string[];
  colors: {
    name: string;
    hex: string;
  }[];
  stock: number;
  rating: number;
  reviewCount: number;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  itemCount: number;
  featured?: boolean;
  isActive?: boolean;
}

export interface CartItem {
  id: string; // unique cart item id: productId_size_color
  productId: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  size: string;
  color: string;
  quantity: number;
  maxStock: number;
}

export interface WishlistItem {
  productId: string;
  addedAt: string;
}

export interface CustomerAddress {
  id: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
  isDefault?: boolean;
  type?: 'home' | 'work';
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  image: string;
  size: string;
  color: string;
  quantity: number;
}

export type CourierCode = 'st_courier' | 'professional_courier' | 'india_post';
export type DeliveryMethodCode = CourierCode | 'local_pickup';
export type PincodeVerificationStatus = 'verified_available' | 'not_serviceable' | 'not_verified';
export type ThresholdOperator = 'gt' | 'gte';
export type OrderStatus =
  | 'Pending Payment'
  | 'Confirmed'
  | 'Processing'
  | 'Ready for Pickup'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type PaymentMethod = 'razorpay' | 'cashfree' | 'cod' | 'upi' | 'whatsapp';
export type ShipmentStatus =
  | 'Not Booked'
  | 'Booked'
  | 'Shipped'
  | 'In Transit'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Delivery Failed'
  | 'Returned to Origin';

export interface DeliveryProvider {
  id: string;
  code: CourierCode;
  name: string;
  displayName: string;
  description: string;
  isEnabled: boolean;
  defaultShippingCharge: number;
  trackingUrlTemplate?: string | null;
  officialTrackingPage?: string | null;
  adminNotes?: string;
  sortOrder: number;
}

export interface DeliveryPincode {
  id: string;
  pincode: string;
  city: string;
  state: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  availability?: PincodeCourierAvailability[];
}

export interface PincodeCourierAvailability {
  id: string;
  pincodeId: string;
  providerId: string;
  providerCode?: CourierCode;
  providerName?: string;
  verificationStatus: PincodeVerificationStatus;
  isServiceable: boolean;
  shippingCharge: number | null;
  estimatedDays?: string | null;
}

export interface StoreLocation {
  id: string;
  code: string;
  storeName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  pickupRadiusKm: number;
  isActive: boolean;
  openingHours: string;
  pickupInstructions: string;
  contactPhone: string;
  contactEmail: string;
}

export interface ShippingSettings {
  id: string;
  freeShippingEnabled: boolean;
  freeShippingThreshold: number;
  thresholdOperator: ThresholdOperator;
  applicableMethods: string[];
  applyAfterDiscount: boolean;
  pickupEnabled: boolean;
  pickupRadiusKm: number;
  unverifiedPincodePolicy: 'block' | 'admin_manual_review';
}

export interface SiteSettings {
  id: string;
  legalBusinessName: string;
  brandName: string;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  registeredAddress: string;
  gstNumber: string;
  businessRegistrationNumber: string;
  returnWindowDays: number | null;
  cancellationWindowHours: number | null;
  refundProcessingDays: string;
  accentColor: string;
  heroBadge: string;
  heroTitle: string;
  heroHighlightWord: string;
  heroSubtitle: string;
  heroPrimaryCtaText: string;
  heroPrimaryCtaLink: string;
  heroSecondaryCtaText: string;
  heroSecondaryCtaLink: string;
  heroImageUrl: string;
  editorialAtelierBadge: string;
  editorialAtelierText: string;
  editorialEyebrow: string;
  editorialTitle: string;
  editorialSubtitle: string;
}

export interface ShipmentEvent {
  id: string;
  shipmentId: string;
  status: string;
  description: string;
  location?: string;
  createdAt: string;
}

export interface Shipment {
  id: string;
  orderId: string;
  providerId?: string | null;
  providerCode?: DeliveryMethodCode | null;
  providerName: string;
  trackingNumber: string;
  trackingUrl: string;
  shipmentStatus: ShipmentStatus;
  bookingDate?: string | null;
  courierNotes?: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  updatedAt?: string;
  events?: ShipmentEvent[];
}

export interface DeliverySnapshot {
  methodCode: DeliveryMethodCode;
  methodName: string;
  pincode?: string;
  verificationStatus?: PincodeVerificationStatus;
  baseCharge: number;
  appliedCharge: number;
  freeShippingApplied: boolean;
  freeShippingRuleSummary?: string;
  courierCostBorneByStore?: boolean;
  pickupStoreId?: string;
  pickupStoreName?: string;
  pickupAddress?: string;
  distanceKm?: number;
  estimatedDays?: string | null;
}

export interface CourierOptionQuote {
  providerId: string;
  code: CourierCode;
  name: string;
  displayName: string;
  description: string;
  verificationStatus: PincodeVerificationStatus;
  serviceable: boolean;
  baseCharge: number;
  finalCharge: number;
  freeShippingApplied: boolean;
  estimatedDays?: string | null;
  officialTrackingPage?: string | null;
  trackingUrlTemplate?: string | null;
}

export interface PickupEligibilityResult {
  eligible: boolean;
  reason: string;
  distanceKm: number | null;
  radiusKm: number;
  store: StoreLocation | null;
  requiresLocationPermission: boolean;
}

export interface PincodeCheckResult {
  validFormat: boolean;
  pincode: string;
  foundInDatabase: boolean;
  isActive: boolean;
  city: string;
  state: string;
  overallStatus: PincodeVerificationStatus;
  message: string;
  couriers: CourierOptionQuote[];
}

export interface ServerQuoteResult {
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode: string | null;
  shippingFee: number;
  baseShippingFee: number;
  freeShippingApplied: boolean;
  freeShippingRuleSummary: string;
  tax: number;
  total: number;
  deliveryMethodCode: DeliveryMethodCode;
  deliveryMethodName: string;
  deliverySnapshot: DeliverySnapshot;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string | null;
  createdAt: string;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  shippingAddress: CustomerAddress;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentId?: string;
  paymentProvider?: string | null;
  gatewayOrderId?: string | null;
  orderStatus: OrderStatus;
  trackingNumber: string;
  estimatedDelivery: string;
  deliveryMethodCode?: DeliveryMethodCode;
  deliveryMethodName?: string;
  deliverySnapshot?: DeliverySnapshot;
  shippingPincode?: string;
  pickupStoreId?: string | null;
  pickupDistanceKm?: number | null;
  callConfirmationRequested?: boolean;
  returnReason?: string;
  returnRequestedAt?: string | null;
  returnStatus?: '' | 'Requested' | 'Approved' | 'Rejected' | 'In Transit' | 'Dropoff Scheduled' | 'Received';
  returnPhotos?: string[];
  returnDeliveryMode?: '' | 'self_dropoff' | 'courier';
  returnCourierName?: string;
  returnTrackingNumber?: string;
  returnCourierNotes?: string;
  returnAdminNote?: string;
  returnApprovedAt?: string | null;
  returnReceivedAt?: string | null;
  refundId?: string;
  refundStatus?: string;
  refundMethod?: '' | 'cashfree' | 'razorpay' | 'manual_gpay' | 'manual_cash' | 'manual_bank';
  refundReference?: string;
  refundAmount?: number | null;
  refundReason?: string;
  refundedAt?: string | null;
  shipment?: Shipment | null;
}

export interface Coupon {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minSpend: number;
  description: string;
  expiryDate: string;
  isActive: boolean;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface ProductReview {
  id: string;
  productId: string;
  userId?: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
  status: ReviewStatus;
  reviewedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  image: string;
  badge?: string;
  isActive: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  phone: string;
  avatar?: string;
  addresses: CustomerAddress[];
}
