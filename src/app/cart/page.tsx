'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel, matchesFreeShippingThreshold } from '@/lib/geo';
import { 
  Trash2, 
  Plus, 
  Minus, 
  ShoppingBag, 
  ArrowRight, 
  ShieldCheck, 
  CheckCircle2, 
  RotateCcw, 
  Truck 
} from 'lucide-react';

export default function CartPage() {
  const { 
    cart, 
    updateCartQuantity, 
    removeFromCart, 
    clearCart, 
    subtotal, 
    shippingFee, 
    total, 
    shippingSettings,
    siteSettings,
    user,
    showToast,
    formatPrice 
  } = useStore();

  const threshold = shippingSettings.freeShippingThreshold || 1000;
  const qualifyingSubtotal = subtotal;
  const unlockedFreeShipping =
    shippingSettings.freeShippingEnabled &&
    matchesFreeShippingThreshold(
      qualifyingSubtotal,
      threshold,
      shippingSettings.thresholdOperator
    );
  const progressPercent = threshold > 0 ? Math.min(100, Math.round((qualifyingSubtotal / threshold) * 100)) : 100;
  const amountToFreeShipping = unlockedFreeShipping
    ? 0
    : Math.max(0, threshold - qualifyingSubtotal + (shippingSettings.thresholdOperator === 'gt' ? 1 : 0));

  if (cart.length === 0) {
    return (
      <div className="bg-white min-h-[70vh] flex flex-col items-center justify-center py-20 px-4">
        <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center text-neutral-400 mb-6">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-black mb-2">
          Your Shopping Bag Is Empty
        </h1>
        <p className="text-sm text-neutral-500 max-w-md text-center mb-8">
          You haven&apos;t added any items yet. Explore our curated collections of luxury suits, jackets, and Supima cotton t-shirts.
        </p>
        <Link href="/shop" className="btn-red py-4 px-8 text-xs font-bold uppercase tracking-widest shadow-md">
          Explore Clothing Catalog &rarr;
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-screen py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between pb-6 border-b border-neutral-200 gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              REVIEW YOUR BAG
            </span>
            <h1 className="text-3xl font-black uppercase tracking-tight text-brand-black">
              Shopping Cart ({cart.reduce((a, b) => a + b.quantity, 0)} Items)
            </h1>
          </div>
          <button
            onClick={clearCart}
            className="text-xs text-neutral-400 hover:text-brand-red transition-colors uppercase font-bold self-start sm:self-auto"
          >
            Clear Entire Bag
          </button>
        </div>

        {/* Free Shipping Progress */}
        {shippingSettings.freeShippingEnabled && (
          <div className="my-6 p-4 bg-neutral-50 border border-neutral-200">
            <div className="flex justify-between text-xs font-medium mb-1.5">
              {!unlockedFreeShipping ? (
                <span>
                  Add <strong className="text-brand-red">{formatPrice(amountToFreeShipping)}</strong> more to qualify for{' '}
                  <strong>FREE Courier Shipping</strong>!{' '}
                  <span className="text-neutral-500">
                    ({formatThresholdRuleLabel(threshold, shippingSettings.thresholdOperator)})
                  </span>
                </span>
              ) : (
                <span className="text-green-700 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-green-600" /> You unlocked FREE Courier Shipping!
                </span>
              )}
              <span className="text-neutral-500 font-semibold">{progressPercent}%</span>
            </div>
            <div className="w-full bg-neutral-200 h-2 overflow-hidden">
              <div className="bg-brand-red h-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        )}

        {/* Grid Layout: Items Table & Summary Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mt-8">
          
          {/* Cart Items Table (8 cols) */}
          <div className="lg:col-span-8">
            <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200">
              {cart.map((item) => (
                <div key={item.id} className="py-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
                  <div className="relative w-24 sm:w-28 aspect-[3/4] bg-neutral-100 overflow-hidden border border-neutral-200 shrink-0">
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      className="object-cover"
                    />
                  </div>

                  <div className="flex-1 flex flex-col justify-between w-full">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-brand-black uppercase tracking-tight">
                          {item.name}
                        </h3>
                        <div className="mt-1 flex gap-3 text-xs text-neutral-500">
                          <span>Size: <strong className="text-neutral-900">{item.size}</strong></span>
                          <span>•</span>
                          <span>Color: <strong className="text-neutral-900">{item.color}</strong></span>
                        </div>
                      </div>

                      <button
                        onClick={() => removeFromCart(item.id)}
                        className="text-neutral-400 hover:text-brand-red p-1 transition-colors"
                        title="Remove product"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-neutral-100">
                      {/* Quantity selector */}
                      <div className="flex items-center border border-neutral-300">
                        <button
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="px-3 py-1.5 text-neutral-600 hover:bg-neutral-100 font-bold"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-4 py-1.5 text-xs font-bold text-brand-black">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          disabled={item.quantity >= item.maxStock}
                          className="px-3 py-1.5 text-neutral-600 hover:bg-neutral-100 font-bold disabled:opacity-30"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Total line item price */}
                      <div className="text-right">
                        <span className="text-base font-black text-brand-black block">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                        {item.quantity > 1 && (
                          <span className="text-[11px] text-neutral-400">
                            {formatPrice(item.price)} each
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex justify-between items-center">
              <Link href="/shop" className="text-xs font-bold uppercase tracking-wider text-brand-black hover:text-brand-red flex items-center gap-1">
                &larr; Continue Shopping
              </Link>
            </div>
          </div>

          {/* Order Summary Card (4 cols) */}
          <div className="lg:col-span-4">
            <div className="bg-neutral-50 p-6 border border-neutral-300 space-y-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black border-b border-neutral-200 pb-3">
                Order Summary
              </h3>

              {/* Price Breakdown */}
              <div className="space-y-2.5 text-xs text-neutral-600 pt-1">
                <div className="flex justify-between">
                  <span>Bag Subtotal</span>
                  <span className="font-semibold text-brand-black">{formatPrice(subtotal)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Estimated Shipping</span>
                  <span className="font-semibold text-brand-black">
                    {shippingFee === 0 ? <strong className="text-green-600 uppercase font-bold">FREE</strong> : formatPrice(shippingFee)}
                  </span>
                </div>

                <div className="flex justify-between text-base font-black text-brand-black border-t border-neutral-200 pt-3">
                  <span>Estimated Total</span>
                  <span className="text-xl text-brand-red">{formatPrice(total)}</span>
                </div>
              </div>

              {/* Checkout Button */}
              <Link
                href={user ? '/checkout' : '/account?redirect=/checkout'}
                onClick={() => {
                  if (!user) {
                    showToast('Please sign in to proceed with your purchase.', 'info');
                  }
                }}
                className="w-full btn-red py-4 text-center font-bold tracking-wider uppercase text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg"
              >
                <span>{user ? 'Proceed to Secure Checkout' : 'Sign In to Checkout'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              {/* Guarantee badges */}
              <div className="space-y-2 pt-2 text-[11px] text-neutral-500 border-t border-neutral-200">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                  <span>Server-verified pricing, inventory & delivery validation</span>
                </div>
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-brand-red shrink-0" />
                  <span>Courier options (ST Courier, Professional Courier, India Post) or In-Store Self Collection within {shippingSettings.pickupRadiusKm} KM</span>
                </div>
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-brand-red shrink-0" />
                  <span>
                    {siteSettings.returnWindowDays != null
                      ? `${siteSettings.returnWindowDays}-day return policy (see Returns Policy)`
                      : 'See Returns & Refunds Policy for return eligibility'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
