'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { formatThresholdRuleLabel, matchesFreeShippingThreshold } from '@/lib/geo';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight, ShieldCheck } from 'lucide-react';

export const CartDrawer = () => {
  const { 
    isCartOpen, 
    setIsCartOpen, 
    cart, 
    updateCartQuantity, 
    removeFromCart, 
    subtotal, 
    shippingFee, 
    total, 
    shippingSettings,
    user,
    showToast,
    formatPrice 
  } = useStore();

  if (!isCartOpen) return null;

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

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => setIsCartOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-brand-red" />
              <h2 className="text-base font-bold uppercase tracking-wider text-brand-black">
                Your Shopping Bag ({cart.reduce((a, b) => a + b.quantity, 0)})
              </h2>
            </div>
            <button
              onClick={() => setIsCartOpen(false)}
              className="p-1 text-neutral-400 hover:text-brand-black transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Free Shipping Progress */}
          {shippingSettings.freeShippingEnabled && (
            <div className="px-5 py-3 bg-neutral-100 border-b border-neutral-200 text-xs">
              {!unlockedFreeShipping ? (
                <p className="text-neutral-700 font-medium mb-1.5">
                  Add <strong className="text-brand-red font-bold">{formatPrice(amountToFreeShipping)}</strong> more to unlock{' '}
                  <span className="font-bold text-black">FREE Courier Shipping</span>!{' '}
                  <span className="text-[11px] text-neutral-500">
                    ({formatThresholdRuleLabel(threshold, shippingSettings.thresholdOperator)})
                  </span>
                </p>
              ) : (
                <p className="text-green-700 font-bold mb-1.5 flex items-center gap-1">
                  You unlocked FREE Courier Shipping!
                </p>
              )}
              <div className="w-full bg-neutral-200 h-1.5 overflow-hidden">
                <div
                  className="bg-brand-red h-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-5 divide-y divide-neutral-100">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center text-neutral-400 mb-4">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold uppercase tracking-wider text-brand-black mb-1">
                  Your bag is empty
                </h3>
                <p className="text-xs text-neutral-500 max-w-xs mb-6">
                  Explore our modern collection of handcrafted tailoring and luxury essentials.
                </p>
                <button
                  onClick={() => setIsCartOpen(false)}
                  className="btn-red"
                >
                  <Link href="/shop">Start Shopping</Link>
                </button>
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.id} className="py-4 flex gap-4">
                  <div className="relative w-20 h-24 bg-neutral-100 shrink-0 overflow-hidden border border-neutral-200">
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      className="object-cover"
                    />
                  </div>

                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start">
                        <h4 className="text-xs font-bold text-brand-black uppercase tracking-tight line-clamp-1 pr-2">
                          {item.name}
                        </h4>
                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="text-neutral-400 hover:text-brand-red transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-[11px] text-neutral-500 mt-0.5 space-x-2">
                        <span>Size: <strong className="text-neutral-800">{item.size}</strong></span>
                        <span>•</span>
                        <span>Color: <strong className="text-neutral-800">{item.color}</strong></span>
                      </div>

                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-xs font-bold text-brand-black">
                          {formatPrice(item.price)}
                        </span>
                        {item.originalPrice && (
                          <span className="text-[10px] text-neutral-400 line-through">
                            {formatPrice(item.originalPrice)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quantity Controls */}
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-neutral-50">
                      <div className="flex items-center border border-neutral-300">
                        <button
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="p-1 hover:bg-neutral-100 text-neutral-600 transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3 text-xs font-bold text-brand-black">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          disabled={item.quantity >= item.maxStock}
                          className="p-1 hover:bg-neutral-100 text-neutral-600 transition-colors disabled:opacity-30"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-xs font-bold text-brand-red">
                        {formatPrice(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer & Checkout button */}
          {cart.length > 0 && (
            <div className="p-5 border-t border-neutral-200 bg-neutral-50 space-y-3">
              <div className="space-y-1.5 text-xs text-neutral-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold text-brand-black">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Estimated Shipping</span>
                  <span className="font-semibold text-brand-black">
                    {shippingFee === 0 ? <strong className="text-green-600 uppercase font-bold">FREE</strong> : formatPrice(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-black text-brand-black pt-2 border-t border-neutral-200">
                  <span>Estimated Total</span>
                  <span className="text-base text-brand-red">{formatPrice(total)}</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link
                  href={user ? '/checkout' : '/account?redirect=/checkout'}
                  onClick={() => {
                    setIsCartOpen(false);
                    if (!user) {
                      showToast('Please sign in to proceed to checkout.', 'info');
                    }
                  }}
                  className="w-full btn-red py-3.5 text-center flex items-center justify-center gap-2"
                >
                  <span>{user ? 'Proceed to Checkout' : 'Sign In to Checkout'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/cart"
                  onClick={() => setIsCartOpen(false)}
                  className="w-full btn-outline py-2.5 text-center text-xs"
                >
                  View Detailed Cart
                </Link>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-neutral-500 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
                <span>Courier rates & pickup eligibility verified at checkout</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
