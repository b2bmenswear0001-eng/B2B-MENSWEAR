'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { getAutoPaymentBadge } from '@/lib/orderStatus';
import confetti from 'canvas-confetti';
import {
  ShieldCheck,
  CreditCard,
  Truck,
  CheckCircle2,
  Lock,
  Banknote,
  MessageCircle,
  ArrowRight,
  Package,
  MapPin,
  Navigation,
  AlertCircle,
  Loader2,
  ExternalLink,
  Store,
  PhoneCall,
} from 'lucide-react';
import {
  DeliveryMethodCode,
  Order,
  PaymentMethod,
  PickupEligibilityResult,
  PincodeCheckResult,
  ServerQuoteResult,
} from '@/types';
import { formatThresholdRuleLabel, isValidIndianPincode, normalizePincode } from '@/lib/geo';
import { apiRequest } from '@/lib/apiClient';
import { openCashfreeModalCheckout } from '@/lib/cashfreeClient';
import { StoreMap } from '@/components/maps/StoreMap';

interface PaymentProviderStatusMap {
  razorpay: { active: boolean; message: string; missingKeys: string[]; publicConfig: { keyId?: string } };
  cashfree: { active: boolean; message: string; missingKeys: string[]; publicConfig: { environment?: string } };
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    cart,
    subtotal,
    shippingSettings,
    primaryStore,
    siteSettings,
    submitVerifiedOrder,
    user,
    authReady,
    formatPrice,
    showToast,
  } = useStore();

  // Customer & Address inputs
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [street, setStreet] = useState(user?.addresses[0]?.street || '');
  const [city, setCity] = useState(user?.addresses[0]?.city || '');
  const [state, setState] = useState(user?.addresses[0]?.state || '');
  const [pincode, setPincode] = useState(user?.addresses[0]?.pincode || '');
  const [landmark, setLandmark] = useState(user?.addresses[0]?.landmark || '');

  // PIN code & courier availability
  const [pincodeCheck, setPincodeCheck] = useState<PincodeCheckResult | null>(null);
  const [isCheckingPincode, setIsCheckingPincode] = useState(false);

  // Geolocation-based local pickup
  const [customerCoords, setCustomerCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [pickupCheck, setPickupCheck] = useState<PickupEligibilityResult | null>(null);
  const [isCheckingLocation, setIsCheckingLocation] = useState(false);
  const [locationDeniedNote, setLocationDeniedNote] = useState('');

  // Selected delivery, call confirmation & payment methods
  const [deliveryMethodCode, setDeliveryMethodCode] = useState<DeliveryMethodCode | ''>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [callConfirmationRequested, setCallConfirmationRequested] = useState(true);
  const [gatewayStatuses, setGatewayStatuses] = useState<PaymentProviderStatusMap | null>(null);

  // Server-authoritative quote
  const [serverQuote, setServerQuote] = useState<ServerQuoteResult | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [isQuoting, setIsQuoting] = useState(false);

  // Checkout submission
  const [isProcessing, setIsProcessing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const redirectedRef = useRef(false);

  const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || siteSettings.supportPhone || '';

  // Sync user profile and default saved address once session hydrates
  useEffect(() => {
    if (!user) return;
    setName((prev) => prev || user.name || '');
    setEmail((prev) => prev || user.email || '');
    setPhone((prev) => prev || user.phone || '');
    const defaultAddr = user.addresses.find((a) => a.isDefault) || user.addresses[0];
    if (defaultAddr) {
      setStreet((prev) => prev || defaultAddr.street || '');
      setCity((prev) => prev || defaultAddr.city || '');
      setState((prev) => prev || defaultAddr.state || '');
      setPincode((prev) => prev || defaultAddr.pincode || '');
      setLandmark((prev) => prev || defaultAddr.landmark || '');
    }
  }, [user]);

  // Require authenticated login for checkout
  useEffect(() => {
    if (authReady && !user && !placedOrder && !redirectedRef.current) {
      redirectedRef.current = true;
      showToast('Please sign in to proceed with checkout.', 'info');
      router.replace('/account?redirect=/checkout');
    }
  }, [authReady, user, placedOrder, router, showToast]);

  // Load gateway configuration status (non-secret availability flags only)
  useEffect(() => {
    fetch('/api/payments/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data?.providers) {
          setGatewayStatuses(data.providers);
          if (data.providers.cashfree?.active) {
            setPaymentMethod('cashfree');
          } else if (data.providers.razorpay?.active) {
            setPaymentMethod('razorpay');
          } else {
            setPaymentMethod('cod');
          }
        }
      })
      .catch(() => {});
  }, []);

  // Run PIN code availability lookup whenever 6 valid digits are entered
  const runPincodeLookup = useCallback(
    async (rawPin: string) => {
      const clean = normalizePincode(rawPin);
      if (!isValidIndianPincode(clean)) {
        setPincodeCheck(null);
        return;
      }
      setIsCheckingPincode(true);
      try {
        const res = await fetch(
          `/api/delivery/check-pincode?pincode=${encodeURIComponent(clean)}&subtotal=${subtotal}&discount=0`,
          { cache: 'no-store' }
        );
        const data: PincodeCheckResult = await res.json();
        setPincodeCheck(data);

        if (data.city && !city) setCity(data.city);
        if (data.state && !state) setState(data.state);

        // Preserve Local Pickup if already chosen and eligible; otherwise auto-pick first serviceable courier
        setDeliveryMethodCode((prev) => {
          if (prev === 'local_pickup' && pickupCheck?.eligible) return 'local_pickup';
          const stillValid = data.couriers.some((c) => c.code === prev && c.serviceable);
          if (stillValid) return prev;
          const firstServiceable = data.couriers.find((c) => c.serviceable);
          return firstServiceable ? firstServiceable.code : '';
        });
      } catch {
        showToast('Could not check PIN code serviceability.', 'error');
      } finally {
        setIsCheckingPincode(false);
      }
    },
    [subtotal, city, state, pickupCheck?.eligible, showToast]
  );

  useEffect(() => {
    const clean = normalizePincode(pincode);
    if (clean.length === 6) {
      runPincodeLookup(clean);
    } else {
      setPincodeCheck(null);
      if (deliveryMethodCode !== 'local_pickup') {
        setDeliveryMethodCode('');
      }
    }
  }, [pincode, subtotal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch authoritative quote from server whenever delivery option or cart changes
  useEffect(() => {
    if (!deliveryMethodCode || cart.length === 0) {
      setServerQuote(null);
      setQuoteError('');
      return;
    }

    if (deliveryMethodCode !== 'local_pickup' && !isValidIndianPincode(normalizePincode(pincode))) {
      setServerQuote(null);
      return;
    }

    let cancelled = false;
    setIsQuoting(true);
    setQuoteError('');

    fetch('/api/shipping/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map((c) => ({
          productId: c.productId,
          size: c.size,
          color: c.color,
          quantity: c.quantity,
        })),
        deliveryMethodCode,
        pincode: normalizePincode(pincode),
        customerLatitude: customerCoords?.latitude ?? null,
        customerLongitude: customerCoords?.longitude ?? null,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.quote) {
          setServerQuote(null);
          setQuoteError(data.error || 'Selected delivery option is unavailable.');
        } else {
          setServerQuote(data.quote);
          setQuoteError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQuoteError('Could not calculate shipping on server.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsQuoting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [deliveryMethodCode, pincode, cart, customerCoords]);

  const handleCheckLocalPickup = () => {
    setLocationDeniedNote('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationDeniedNote(
        'Browser location is unavailable on this device. Please enter your 6-digit PIN code below for courier delivery.'
      );
      return;
    }

    setIsCheckingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setCustomerCoords(coords);
        try {
          const res = await fetch('/api/delivery/check-pickup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(coords),
          });
          const result: PickupEligibilityResult = await res.json();
          setPickupCheck(result);
          if (!result.eligible && deliveryMethodCode === 'local_pickup') {
            setDeliveryMethodCode('');
          }
        } catch {
          setLocationDeniedNote('Unable to check store distance right now. You can continue with courier delivery.');
        } finally {
          setIsCheckingLocation(false);
        }
      },
      () => {
        setIsCheckingLocation(false);
        setCustomerCoords(null);
        setPickupCheck(null);
        setLocationDeniedNote(
          'Location permission was not granted. In-Store Self Collection cannot be verified without coordinates — please enter your 6-digit PIN code to choose a courier.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  if (!authReady) {
    return (
      <div className="bg-white min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-red mb-3" />
        <p className="text-xs uppercase font-bold tracking-widest text-neutral-500">
          Verifying Account Session...
        </p>
      </div>
    );
  }

  if (!user && !placedOrder) {
    return (
      <div className="bg-white min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 bg-neutral-100 rounded-full flex items-center justify-center text-brand-red mb-4">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-black uppercase tracking-tight text-brand-black mb-2">
          Sign In Required for Checkout
        </h2>
        <p className="text-xs text-neutral-500 mb-6">
          Please sign in to your account to continue placing your order.
        </p>
        <Link href="/account?redirect=/checkout" className="btn-red py-3 px-8 text-xs font-bold uppercase tracking-wider">
          Sign In / Create Account &rarr;
        </Link>
      </div>
    );
  }

  if (cart.length === 0 && !placedOrder) {
    return (
      <div className="bg-white min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <Package className="w-16 h-16 text-neutral-300 mb-4" />
        <h2 className="text-2xl font-black uppercase tracking-tight text-brand-black mb-2">
          No Items Ready for Checkout
        </h2>
        <p className="text-xs text-neutral-500 mb-6">Your shopping bag is currently empty.</p>
        <Link href="/shop" className="btn-red py-3 px-8 text-xs font-bold uppercase tracking-wider">
          Return to Shop &rarr;
        </Link>
      </div>
    );
  }

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#E50914', '#111111', '#FFFFFF', '#FFD700'],
      });
    } catch {}
  };

  const loadRazorpayScript = (): Promise<boolean> =>
    new Promise((resolve) => {
      if ((window as any).Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const buildWhatsAppLink = (order: Order) => {
    const items = order.items
      .map((i) => `- ${i.name} (Size ${i.size}, ${i.color}, Qty ${i.quantity}) — Rs.${i.price * i.quantity}`)
      .join('\n');
    const message =
      `Hello! I would like to confirm my order.\n\n` +
      `Order: ${order.orderNumber}\n` +
      `Delivery: ${order.deliveryMethodName || order.deliveryMethodCode}\n` +
      `Items:\n${items}\n` +
      `Total Payable: Rs.${order.total}\n` +
      `Name: ${order.customer.name}\n` +
      `Phone: ${order.customer.phone}\n` +
      `Payment Status: ${order.paymentStatus}`;
    const digits = WHATSAPP_NUMBER.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      router.push('/account?redirect=/checkout');
      return;
    }

    if (!name.trim() || !email.trim() || phone.replace(/\D/g, '').length < 10) {
      showToast('Please provide your full name, email, and a valid 10-digit mobile number.', 'error');
      return;
    }

    if (!deliveryMethodCode) {
      showToast('Please select a verified delivery method or eligible In-Store Self Collection.', 'error');
      return;
    }

    if (deliveryMethodCode !== 'local_pickup') {
      if (!isValidIndianPincode(normalizePincode(pincode))) {
        showToast('Please enter a valid 6-digit Indian PIN code.', 'error');
        return;
      }
      if (!street.trim() || !city.trim() || !state.trim()) {
        showToast('Please complete your street address, city, and state.', 'error');
        return;
      }
    }

    if (paymentMethod === 'razorpay' && !gatewayStatuses?.razorpay?.active) {
      showToast('Razorpay is not configured on the server yet. Choose Cash on Delivery for testing.', 'error');
      return;
    }
    if (paymentMethod === 'cashfree' && !gatewayStatuses?.cashfree?.active) {
      showToast('Cashfree is not configured on the server yet. Choose Cash on Delivery for testing.', 'error');
      return;
    }

    setIsProcessing(true);

    try {
      const orderResult = await submitVerifiedOrder({
        customer: { name: name.trim(), email: email.trim(), phone: phone.trim() },
        shippingAddress: {
          id: 'addr-' + Date.now(),
          name: name.trim(),
          phone: phone.trim(),
          street:
            street.trim() ||
            (deliveryMethodCode === 'local_pickup'
              ? primaryStore.address || 'In-Store Self Collection'
              : ''),
          city: city.trim() || (deliveryMethodCode === 'local_pickup' ? primaryStore.city : ''),
          state: state.trim() || (deliveryMethodCode === 'local_pickup' ? primaryStore.state : ''),
          pincode:
            normalizePincode(pincode) ||
            (deliveryMethodCode === 'local_pickup' ? primaryStore.pincode : ''),
          landmark: landmark.trim(),
          isDefault: true,
          type: 'home',
        },
        deliveryMethodCode,
        pincode: normalizePincode(pincode),
        customerLatitude: customerCoords?.latitude ?? null,
        customerLongitude: customerCoords?.longitude ?? null,
        paymentMethod,
        callConfirmationRequested,
        clientSubmittedShippingFee: serverQuote?.shippingFee,
        clientSubmittedTotal: serverQuote?.total,
      });

      if (!orderResult.ok || !orderResult.order) {
        if (orderResult.recalculatedQuote) {
          setServerQuote(orderResult.recalculatedQuote);
        }
        showToast(orderResult.error || 'Could not place order.', 'error');
        setIsProcessing(false);
        return;
      }

      const createdOrder = orderResult.order;

      // Online Razorpay Flow (only when Razorpay keys are configured & active)
      if (paymentMethod === 'razorpay') {
        const gwRes = await apiRequest<{
          ok: boolean;
          active: boolean;
          gatewayOrderId?: string;
          amount?: number;
          checkoutPayload?: { key?: string; order_id?: string; amount?: number; currency?: string };
        }>('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({ provider: 'razorpay', orderId: createdOrder.id }),
        });

        if (!gwRes.ok || !gwRes.data.active || !gwRes.data.checkoutPayload?.key) {
          showToast(gwRes.data.error || 'Payment gateway unavailable.', 'error');
          setPlacedOrder(createdOrder);
          setIsProcessing(false);
          return;
        }

        const loaded = await loadRazorpayScript();
        if (!loaded) {
          showToast('Could not load Razorpay checkout script.', 'error');
          setIsProcessing(false);
          return;
        }

        const rzp = new (window as any).Razorpay({
          key: gwRes.data.checkoutPayload.key,
          amount: gwRes.data.checkoutPayload.amount,
          currency: gwRes.data.checkoutPayload.currency || 'INR',
          order_id: gwRes.data.checkoutPayload.order_id,
          name: siteSettings.brandName || 'B2B MENSWEAR',
          description: `Order ${createdOrder.orderNumber}`,
          prefill: { name, email, contact: phone },
          theme: { color: '#E50914' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            const verifyRes = await apiRequest<{ verified: boolean }>('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                provider: 'razorpay',
                orderId: createdOrder.id,
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              }),
            });

            if (verifyRes.ok && verifyRes.data.verified) {
              setPlacedOrder({
                ...createdOrder,
                paymentStatus: 'paid',
                paymentId: response.razorpay_payment_id,
                orderStatus: 'Confirmed',
              });
              triggerConfetti();
              showToast(`Payment verified for Order #${createdOrder.orderNumber}!`, 'success');
            } else {
              showToast(verifyRes.data.error || 'Payment signature verification failed.', 'error');
              setPlacedOrder(createdOrder);
            }
            setIsProcessing(false);
          },
          modal: {
            ondismiss: () => {
              showToast('Payment was cancelled before completion. Order saved as Pending Payment.', 'info');
              setPlacedOrder(createdOrder);
              setIsProcessing(false);
            },
          },
        });
        rzp.open();
        return;
      }

      // Cashfree PG SDK v3 Flow (Sandbox Test Mode or Production)
      if (paymentMethod === 'cashfree') {
        const gwRes = await apiRequest<{
          ok: boolean;
          active: boolean;
          gatewayOrderId?: string;
          paymentSessionId?: string;
          checkoutPayload?: { environment?: string };
        }>('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({
            provider: 'cashfree',
            orderId: createdOrder.id,
            returnUrl: `${window.location.origin}/account?order=${encodeURIComponent(createdOrder.id)}&cf_order_id={order_id}`,
          }),
        });

        if (!gwRes.ok || !gwRes.data.active || !gwRes.data.paymentSessionId || !gwRes.data.gatewayOrderId) {
          showToast(gwRes.data.error || 'Cashfree gateway unavailable.', 'error');
          setPlacedOrder(createdOrder);
          setIsProcessing(false);
          return;
        }

        let cfResult: { error?: { message?: string } } = {};
        try {
          cfResult = await openCashfreeModalCheckout({
            paymentSessionId: gwRes.data.paymentSessionId,
            environment: gwRes.data.checkoutPayload?.environment,
          });
        } catch (sdkErr: any) {
          showToast(sdkErr?.message || 'Could not load Cashfree checkout SDK.', 'error');
          setPlacedOrder(createdOrder);
          setIsProcessing(false);
          return;
        }

        if (cfResult?.error) {
          showToast(
            cfResult.error.message || 'Cashfree checkout window closed before completion. You can retry from My Orders.',
            'info'
          );
          setPlacedOrder(createdOrder);
          setIsProcessing(false);
          return;
        }

        const verifyRes = await apiRequest<{
          verified?: boolean;
          gatewayPaymentId?: string;
          error?: string;
        }>('/api/payments/verify', {
          method: 'POST',
          body: JSON.stringify({
            provider: 'cashfree',
            orderId: createdOrder.id,
            gatewayOrderId: gwRes.data.gatewayOrderId,
          }),
        });

        if (verifyRes.ok && verifyRes.data.verified) {
          setPlacedOrder({
            ...createdOrder,
            paymentStatus: 'paid',
            paymentId: verifyRes.data.gatewayPaymentId || gwRes.data.gatewayOrderId,
            orderStatus: 'Confirmed',
          });
          triggerConfetti();
          showToast(`Cashfree payment verified for Order #${createdOrder.orderNumber}!`, 'success');
        } else {
          showToast(
            verifyRes.data.error || 'Payment not confirmed yet. Order saved as Pending Payment — verify in My Orders.',
            'info'
          );
          setPlacedOrder(createdOrder);
        }

        setIsProcessing(false);
        return;
      }

      // Offline / COD / WhatsApp: paymentStatus remains 'pending'
      setPlacedOrder(createdOrder);
      setIsProcessing(false);
      triggerConfetti();
      showToast(`Order #${createdOrder.orderNumber} placed successfully!`, 'success');
    } catch {
      showToast('Unexpected error while submitting order.', 'error');
      setIsProcessing(false);
    }
  };

  // ORDER CONFIRMATION VIEW
  if (placedOrder) {
    return (
      <div className="bg-neutral-50 min-h-screen py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto bg-white p-8 sm:p-12 border border-neutral-300 shadow-xl">
          <div className="text-center pb-8 border-b border-neutral-200">
            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <span className="text-xs font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              {placedOrder.paymentStatus === 'paid'
                ? 'PAYMENT VERIFIED & ORDER CONFIRMED'
                : placedOrder.paymentMethod === 'whatsapp'
                ? 'ORDER RECEIVED — CONFIRM VIA WHATSAPP'
                : placedOrder.paymentMethod === 'cod'
                ? 'ORDER RECEIVED — PAY ON DELIVERY / PICKUP'
                : 'ORDER SAVED — PAYMENT PENDING'}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-brand-black">
              Thank You For Your Order!
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 mt-2">
              Order confirmation recorded for <strong>{placedOrder.customer.email}</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-8 p-4 bg-neutral-100 border border-neutral-200 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-neutral-400 block">Order Number</span>
              <span className="font-mono font-bold text-brand-black">{placedOrder.orderNumber}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-neutral-400 block">Delivery Method</span>
              <span className="font-bold text-brand-black">
                {placedOrder.deliveryMethodName || placedOrder.deliveryMethodCode}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-neutral-400 block">Payment Status</span>
              <span className="font-bold text-brand-black uppercase">
                {getAutoPaymentBadge(placedOrder).badgeText}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-neutral-400 block">Shipment Status</span>
              <span className="font-bold text-brand-red">
                {placedOrder.shipment?.shipmentStatus || 'Not Booked'}
              </span>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-3">
              Ordered Items
            </h3>
            <div className="divide-y divide-neutral-200 border border-neutral-200">
              {placedOrder.items.map((item, idx) => (
                <div key={idx} className="p-3 flex items-center gap-4 bg-white">
                  <div className="relative w-14 h-18 bg-neutral-100 shrink-0 border border-neutral-200">
                    <Image src={item.image} alt={item.name} fill className="object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-brand-black uppercase truncate">{item.name}</h4>
                    <p className="text-[11px] text-neutral-500">
                      Size: {item.size} • Color: {item.color} • Qty: {item.quantity}
                    </p>
                  </div>
                  <div className="text-xs font-bold text-brand-black">
                    {formatPrice(item.price * item.quantity)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 bg-neutral-50 border border-neutral-200 text-xs text-neutral-600 mb-8 space-y-1">
            {placedOrder.deliveryMethodCode === 'local_pickup' ? (
              <>
                <p>
                  <strong>Collection Store:</strong> {placedOrder.deliverySnapshot?.pickupStoreName || primaryStore.storeName}
                </p>
                {primaryStore.openingHours && (
                  <p>
                    <strong>Hours:</strong> {primaryStore.openingHours}
                  </p>
                )}
                {primaryStore.pickupInstructions && (
                  <p>
                    <strong>Instructions:</strong> {primaryStore.pickupInstructions}
                  </p>
                )}
              </>
            ) : (
              <>
                <p>
                  <strong>Delivery Address:</strong> {placedOrder.shippingAddress.street},{' '}
                  {placedOrder.shippingAddress.city}, {placedOrder.shippingAddress.state} -{' '}
                  {placedOrder.shippingAddress.pincode}
                </p>
                <p className="text-neutral-500">
                  Our store team books shipments manually with {placedOrder.deliveryMethodName}. Tracking details will appear in your My Orders page once dispatched.
                </p>
              </>
            )}
            <div className="pt-2 border-t border-neutral-200 mt-2 flex items-start gap-2">
              <PhoneCall className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
              <p>
                <strong>Pre-Dispatch Call Confirmation:</strong>{' '}
                {placedOrder.callConfirmationRequested !== false
                  ? `Requested — our team will call ${placedOrder.customer.phone} before dispatch for delivery timing and any further garment questions.${primaryStore.contactPhone ? ` (Store Desk: ${primaryStore.contactPhone})` : ''}`
                  : 'Opted out (automatic email updates will still be sent).'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {placedOrder.paymentMethod === 'whatsapp' && WHATSAPP_NUMBER && (
              <a
                href={buildWhatsAppLink(placedOrder)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 bg-green-600 hover:bg-green-700 text-white py-3.5 text-center text-xs font-bold uppercase flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> Send Order on WhatsApp
              </a>
            )}
            <Link href="/account" className="flex-1 btn-red py-3.5 text-center text-xs font-bold uppercase">
              Track in My Orders
            </Link>
            <Link href="/shop" className="flex-1 btn-outline py-3.5 text-center text-xs font-bold uppercase">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displayedSubtotal = serverQuote?.subtotal ?? subtotal;
  const displayedShipping = serverQuote ? serverQuote.shippingFee : 0;
  const displayedTotal = serverQuote
    ? serverQuote.total
    : Math.max(0, subtotal + displayedShipping);

  const freeShippingBanner = shippingSettings.freeShippingEnabled
    ? formatThresholdRuleLabel(shippingSettings.freeShippingThreshold, shippingSettings.thresholdOperator)
    : 'Free courier shipping is currently disabled';

  const mapsLink =
    primaryStore.latitude != null && primaryStore.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${primaryStore.latitude},${primaryStore.longitude}`
      : null;

  return (
    <div className="bg-neutral-50 min-h-screen py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between pb-6 border-b border-neutral-200 mb-8">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              SERVER-VERIFIED CHECKOUT
            </span>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black">
              Delivery & Order Placement
            </h1>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-green-700 font-bold bg-green-50 px-3 py-1.5 border border-green-200">
            <Lock className="w-3.5 h-3.5" /> Verified Inventory & Pricing
          </div>
        </div>

        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Left Form Columns */}
          <div className="lg:col-span-7 space-y-8">
            {/* Step 1: Customer & Shipping Address */}
            <div className="bg-white p-6 sm:p-8 border border-neutral-200 shadow-sm space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
                <span className="w-6 h-6 bg-brand-red text-white text-xs font-bold rounded-full flex items-center justify-center">
                  1
                </span>
                <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
                  Customer & Delivery Information
                </h2>
              </div>

              {user && user.addresses.length > 0 && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block mb-2">
                    Fill from Saved Addresses:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {user.addresses.map((addr) => (
                      <button
                        type="button"
                        key={addr.id}
                        onClick={() => {
                          setName(addr.name);
                          setPhone(addr.phone);
                          setStreet(addr.street);
                          setCity(addr.city);
                          setState(addr.state);
                          setPincode(addr.pincode);
                          setLandmark(addr.landmark || '');
                        }}
                        className="text-xs border border-neutral-300 px-3 py-1.5 bg-neutral-50 hover:border-brand-black font-medium transition-colors"
                      >
                        {addr.name} — {addr.city} ({addr.pincode})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Customer Full Name"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Mobile Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    6-Digit Indian PIN Code {deliveryMethodCode === 'local_pickup' ? '(Optional for self-collection)' : '*'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      required={deliveryMethodCode !== 'local_pickup'}
                      value={pincode}
                      onChange={(e) => setPincode(normalizePincode(e.target.value))}
                      placeholder="e.g. 600001"
                      className="min-w-0 flex-1 border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => runPincodeLookup(pincode)}
                      disabled={isCheckingPincode || normalizePincode(pincode).length !== 6}
                      className="btn-outline px-3 py-2 text-[11px] font-bold uppercase disabled:opacity-40"
                    >
                      {isCheckingPincode ? '...' : 'Verify'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                  Full Street Address {deliveryMethodCode === 'local_pickup' ? '(Optional for self-collection)' : '*'}
                </label>
                <input
                  type="text"
                  required={deliveryMethodCode !== 'local_pickup'}
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="House/Flat No, Building, Street, Area"
                  className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    City {deliveryMethodCode === 'local_pickup' ? '' : '*'}
                  </label>
                  <input
                    type="text"
                    required={deliveryMethodCode !== 'local_pickup'}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    State {deliveryMethodCode === 'local_pickup' ? '' : '*'}
                  </label>
                  <input
                    type="text"
                    required={deliveryMethodCode !== 'local_pickup'}
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="State"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Landmark (Optional)
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Near landmark"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Delivery Method Selection + Local Pickup Geolocation */}
            <div className="bg-white p-6 sm:p-8 border border-neutral-200 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-neutral-100">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 bg-brand-red text-white text-xs font-bold rounded-full flex items-center justify-center">
                    2
                  </span>
                  <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
                    Select Delivery Method
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-neutral-500">
                  {freeShippingBanner}
                </span>
              </div>

              {/* Optional Browser Geolocation for Free Local Store Pickup */}
              {shippingSettings.pickupEnabled && (
                <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Store className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <span className="font-bold uppercase text-brand-black block">
                          In-Store Self Collection (Within {primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm} KM)
                        </span>
                        <span className="text-neutral-600 text-[11px]">
                          {primaryStore.isActive && primaryStore.latitude != null
                            ? `Visit ${primaryStore.storeName}${primaryStore.address ? ` (${primaryStore.address})` : ''} to collect your order in person.`
                            : 'Check whether your location is within our configured store collection radius.'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCheckLocalPickup}
                      disabled={isCheckingLocation}
                      className="btn-outline px-3 py-2 text-[11px] font-bold uppercase flex items-center gap-1.5"
                    >
                      {isCheckingLocation ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Navigation className="w-3.5 h-3.5 text-brand-red" />
                      )}
                      <span>{isCheckingLocation ? 'Locating...' : 'Use My Current Location'}</span>
                    </button>
                  </div>

                  {locationDeniedNote && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2.5">
                      {locationDeniedNote}
                    </p>
                  )}

                  {pickupCheck && !pickupCheck.eligible && (
                    <p className="text-[11px] text-neutral-700 bg-white border border-neutral-200 p-2.5">
                      {pickupCheck.reason}
                    </p>
                  )}

                  {pickupCheck?.eligible && (
                    <label
                      className={`p-3.5 border-2 cursor-pointer transition-all flex items-start justify-between gap-3 bg-white ${
                        deliveryMethodCode === 'local_pickup'
                          ? 'border-brand-red bg-red-50/30'
                          : 'border-green-300 hover:border-brand-black'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="deliveryMethod"
                          value="local_pickup"
                          checked={deliveryMethodCode === 'local_pickup'}
                          onChange={() => setDeliveryMethodCode('local_pickup')}
                          className="accent-brand-red mt-1"
                        />
                        <div className="text-xs space-y-1">
                          <span className="font-bold text-brand-black uppercase block">
                            In-Store Self Collection ({pickupCheck.distanceKm} KM away)
                          </span>
                          <span className="text-[11px] text-green-700 font-semibold block">
                            {pickupCheck.reason}
                          </span>
                          {primaryStore.openingHours && (
                            <span className="text-[11px] text-neutral-500 block">
                              Hours: {primaryStore.openingHours}
                            </span>
                          )}
                          {primaryStore.pickupInstructions && (
                            <span className="text-[11px] text-neutral-500 block">
                              {primaryStore.pickupInstructions}
                            </span>
                          )}
                          {mapsLink && (
                            <a
                              href={mapsLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-red hover:underline mt-1"
                            >
                              <MapPin className="w-3 h-3" /> Open Store Directions in Google Maps
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-black text-green-700 uppercase shrink-0">₹0 SHIPPING</span>
                    </label>
                  )}

                  {mapsLink && !pickupCheck && (
                    <div className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-brand-red" />
                      <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="underline hover:text-brand-black">
                        View store location on Google Maps
                      </a>
                    </div>
                  )}

                  {pickupCheck && primaryStore.latitude != null && primaryStore.longitude != null && (
                    <div className="space-y-1.5 pt-1">
                      <StoreMap
                        latitude={primaryStore.latitude}
                        longitude={primaryStore.longitude}
                        pickupRadiusKm={primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm}
                        storeName={primaryStore.storeName}
                        addressLabel={primaryStore.address}
                        customerLatitude={customerCoords?.latitude ?? null}
                        customerLongitude={customerCoords?.longitude ?? null}
                        heightClassName="h-48"
                      />
                      <p className="text-[10px] text-neutral-500">
                        Red pin: Store collection point ({primaryStore.pickupRadiusKm || shippingSettings.pickupRadiusKm} KM circle) · Green dot: Your location
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Courier Providers List (based on PIN code check) */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-brand-red" />
                  <span>Courier Delivery Options (Booked Manually by Store Team)</span>
                </h3>

                {normalizePincode(pincode).length !== 6 && (
                  <div className="p-4 border border-dashed border-neutral-300 text-xs text-neutral-500">
                    Enter your 6-digit Indian PIN code above to check verified availability for ST Courier, Professional Courier, and India Post.
                  </div>
                )}

                {isCheckingPincode && (
                  <div className="p-4 border border-neutral-200 text-xs text-neutral-500 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-brand-red" />
                    Checking courier serviceability for PIN {pincode}...
                  </div>
                )}

                {pincodeCheck && !isCheckingPincode && (
                  <div className="space-y-3">
                    <div
                      className={`p-3 border text-xs flex items-start gap-2 ${
                        pincodeCheck.overallStatus === 'verified_available'
                          ? 'bg-green-50 border-green-200 text-green-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{pincodeCheck.message}</span>
                    </div>

                    {pincodeCheck.couriers.map((courier) => {
                      const isSelected = deliveryMethodCode === courier.code;
                      const statusLabel =
                        courier.verificationStatus === 'verified_available'
                          ? 'Verified Available'
                          : courier.verificationStatus === 'not_serviceable'
                          ? 'Not Serviceable'
                          : 'Availability Not Verified';

                      return (
                        <label
                          key={courier.code}
                          className={`p-4 border-2 transition-all flex items-start justify-between gap-3 ${
                            !courier.serviceable
                              ? 'border-neutral-200 bg-neutral-100/70 opacity-65 cursor-not-allowed'
                              : isSelected
                              ? 'border-brand-red bg-red-50/20 cursor-pointer'
                              : 'border-neutral-200 hover:border-brand-black cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="radio"
                              name="deliveryMethod"
                              value={courier.code}
                              disabled={!courier.serviceable}
                              checked={isSelected}
                              onChange={() => setDeliveryMethodCode(courier.code)}
                              className="accent-brand-red mt-1"
                            />
                            <div className="text-xs space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-brand-black uppercase">
                                  {courier.displayName}
                                </span>
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    courier.verificationStatus === 'verified_available'
                                      ? 'bg-green-100 text-green-800'
                                      : courier.verificationStatus === 'not_serviceable'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              {courier.description && (
                                <p className="text-[11px] text-neutral-500">{courier.description}</p>
                              )}
                              {courier.estimatedDays && (
                                <p className="text-[11px] text-neutral-600 font-medium">
                                  Estimated transit: {courier.estimatedDays}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right text-xs shrink-0">
                            {courier.serviceable ? (
                              courier.freeShippingApplied ? (
                                <div>
                                  <span className="font-black text-green-700 uppercase block">FREE</span>
                                  {courier.baseCharge > 0 && (
                                    <span className="text-[10px] text-neutral-400 line-through">
                                      {formatPrice(courier.baseCharge)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="font-bold text-brand-black">
                                  {formatPrice(courier.finalCharge)}
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-neutral-400 font-semibold">—</span>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {quoteError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                    {quoteError}
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Payment Selection */}
            <div className="bg-white p-6 sm:p-8 border border-neutral-200 shadow-sm space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
                <span className="w-6 h-6 bg-brand-red text-white text-xs font-bold rounded-full flex items-center justify-center">
                  3
                </span>
                <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
                  Select Payment Method
                </h2>
              </div>

              {gatewayStatuses && !gatewayStatuses.cashfree?.active && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <strong className="block">Cashfree Test (Sandbox) Credentials Pending</strong>
                  <span>
                    Cashfree online checkout is ready in sandbox mode once CASHFREE_APP_ID and CASHFREE_SECRET_KEY are added to environment secrets. Meanwhile, you can place full test orders via Cash on Delivery or WhatsApp.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {gatewayStatuses?.razorpay?.active && (
                  <label
                    className={`p-4 border-2 transition-all flex items-start gap-3 ${
                      paymentMethod === 'razorpay'
                        ? 'border-brand-red bg-red-50/20 cursor-pointer'
                        : 'border-neutral-200 hover:border-brand-black cursor-pointer'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      value="razorpay"
                      checked={paymentMethod === 'razorpay'}
                      onChange={() => setPaymentMethod('razorpay')}
                      className="accent-brand-red mt-1"
                    />
                    <div>
                      <span className="font-bold text-brand-black uppercase flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-brand-red" /> Razorpay
                      </span>
                      <span className="text-[11px] text-neutral-500 block mt-0.5">
                        Cards, UPI & Netbanking (Server-verified)
                      </span>
                    </div>
                  </label>
                )}

                <label
                  className={`p-4 border-2 transition-all flex items-start gap-3 ${
                    !gatewayStatuses?.cashfree?.active
                      ? 'border-neutral-200 bg-neutral-100/70 opacity-75 cursor-not-allowed'
                      : paymentMethod === 'cashfree'
                      ? 'border-brand-red bg-red-50/20 cursor-pointer'
                      : 'border-neutral-200 hover:border-brand-black cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="cashfree"
                    disabled={!gatewayStatuses?.cashfree?.active}
                    checked={paymentMethod === 'cashfree'}
                    onChange={() => setPaymentMethod('cashfree')}
                    className="accent-brand-red mt-1"
                  />
                  <div>
                    <span className="font-bold text-brand-black uppercase flex items-center gap-1.5 flex-wrap">
                      <CreditCard className="w-3.5 h-3.5 text-brand-red" /> Cashfree PG
                      {gatewayStatuses?.cashfree?.active &&
                        gatewayStatuses.cashfree.publicConfig?.environment !== 'production' && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 font-bold">
                            TEST SANDBOX
                          </span>
                        )}
                    </span>
                    <span className="text-[11px] text-neutral-500 block mt-0.5">
                      {gatewayStatuses?.cashfree?.active
                        ? gatewayStatuses.cashfree.publicConfig?.environment !== 'production'
                          ? 'Sandbox UPI / Test Card / NetBanking verification'
                          : 'UPI, Cards & NetBanking (Server-verified)'
                        : 'Awaiting Cashfree Test API keys in server env'}
                    </span>
                  </div>
                </label>

                <label
                  className={`p-4 border-2 cursor-pointer transition-all flex items-start gap-3 ${
                    paymentMethod === 'cod' ? 'border-brand-red bg-red-50/20' : 'border-neutral-200 hover:border-brand-black'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="cod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="accent-brand-red mt-1"
                  />
                  <div>
                    <span className="font-bold text-brand-black uppercase flex items-center gap-1.5">
                      <Banknote className="w-3.5 h-3.5 text-brand-red" /> Cash on Delivery / At Store
                    </span>
                    <span className="text-[11px] text-neutral-500 block mt-0.5">
                      Pay upon courier delivery or at the store counter during self collection (status: pending)
                    </span>
                  </div>
                </label>

                <label
                  className={`p-4 border-2 cursor-pointer transition-all flex items-start gap-3 ${
                    paymentMethod === 'whatsapp' ? 'border-brand-red bg-red-50/20' : 'border-neutral-200 hover:border-brand-black'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="whatsapp"
                    checked={paymentMethod === 'whatsapp'}
                    onChange={() => setPaymentMethod('whatsapp')}
                    className="accent-brand-red mt-1"
                  />
                  <div>
                    <span className="font-bold text-brand-black uppercase flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-green-600" /> WhatsApp Order Confirmation
                    </span>
                    <span className="text-[11px] text-neutral-500 block mt-0.5">
                      Book order pending payment confirmation with store team
                    </span>
                  </div>
                </label>
              </div>

              {/* Pre-dispatch Call Confirmation Suggestion */}
              <div className="p-4 border border-neutral-200 bg-neutral-50">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={callConfirmationRequested}
                    onChange={(e) => setCallConfirmationRequested(e.target.checked)}
                    className="accent-brand-red mt-1"
                  />
                  <div className="text-xs">
                    <span className="font-bold uppercase tracking-wide text-brand-black flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5 text-brand-red" /> Request Pre-Dispatch Call Confirmation (Suggested)
                    </span>
                    <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                      Recommended before dispatch: our store team will call{' '}
                      <strong className="text-brand-black">{phone || 'your mobile number'}</strong> to confirm courier delivery timing, sizing & any further garment information.
                      {primaryStore.contactPhone ? (
                        <span className="block text-neutral-500 mt-0.5">
                          Store Support Phone: <strong className="font-mono">{primaryStore.contactPhone}</strong>
                        </span>
                      ) : null}
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Right Sticky Order Summary */}
          <div className="lg:col-span-5">
            <div className="bg-white border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-6 lg:sticky lg:top-24">
              <h2 className="text-base font-black uppercase tracking-tight text-brand-black pb-3 border-b border-neutral-200">
                Order Summary ({cart.reduce((a, b) => a + b.quantity, 0)} Items)
              </h2>

              <div className="max-h-60 overflow-y-auto divide-y divide-neutral-100 pr-2 space-y-2">
                {cart.map((item) => (
                  <div key={item.id} className="pt-2 first:pt-0 flex items-center justify-between text-xs gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-12 h-14 bg-neutral-100 shrink-0 border border-neutral-200">
                        <Image src={item.image} alt={item.name} fill className="object-cover" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-brand-black uppercase truncate">{item.name}</h4>
                        <span className="text-[11px] text-neutral-500">
                          {item.size} / {item.color} • Qty: {item.quantity}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-brand-black shrink-0">
                      {formatPrice(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-xs text-neutral-600 border-t border-neutral-200 pt-4">
                <div className="flex justify-between">
                  <span>Products Subtotal</span>
                  <span className="font-semibold text-brand-black">{formatPrice(displayedSubtotal)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>
                    Shipping Charge
                    {serverQuote?.deliveryMethodName ? ` (${serverQuote.deliveryMethodName})` : ''}
                  </span>
                  <span className="font-semibold text-brand-black">
                    {isQuoting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin inline" />
                    ) : !deliveryMethodCode ? (
                      <span className="text-neutral-400">Select method</span>
                    ) : displayedShipping === 0 ? (
                      <strong className="text-green-600 uppercase font-bold">FREE</strong>
                    ) : (
                      formatPrice(displayedShipping)
                    )}
                  </span>
                </div>
                {serverQuote?.freeShippingRuleSummary && (
                  <div className="text-[11px] text-neutral-500">
                    Rule: {serverQuote.freeShippingRuleSummary}
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-brand-black border-t border-neutral-200 pt-3">
                  <span>Final Payable Amount</span>
                  <span className="text-xl text-brand-red">{formatPrice(displayedTotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isProcessing || !deliveryMethodCode || Boolean(quoteError) || isQuoting}
                className="w-full btn-red py-4 text-xs sm:text-sm font-bold uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
              >
                {isProcessing ? (
                  <span>Verifying Order on Server...</span>
                ) : (
                  <>
                    <span>Place Order ({formatPrice(displayedTotal)})</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-2 text-[10px] text-neutral-500">
                <ShieldCheck className="w-4 h-4 text-green-600" />
                <span>Prices, inventory & shipping charges verified securely on the server</span>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
