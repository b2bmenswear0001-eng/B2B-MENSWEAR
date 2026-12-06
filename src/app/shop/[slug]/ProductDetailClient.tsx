'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { ProductCard } from '@/components/product/ProductCard';
import { PincodeCheckResult } from '@/types';
import { formatThresholdRuleLabel } from '@/lib/geo';
import { 
  Star, 
  Heart, 
  ShoppingBag, 
  Truck, 
  RotateCcw, 
  ShieldCheck, 
  Ruler, 
  Check, 
  Share2, 
  ChevronRight, 
  X,
  MessageSquare,
  Sparkles,
  Loader2,
  AlertCircle,
  Clock,
  Lock,
  Trash2
} from 'lucide-react';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;
  const { 
    products, 
    catalogReady,
    user,
    orders,
    shippingSettings,
    siteSettings,
    getProductBySlug, 
    addToCart, 
    toggleWishlist, 
    isInWishlist, 
    getProductReviews, 
    getMyProductReviews,
    getProductRatingStats,
    addReview, 
    deleteReview,
    formatPrice,
    showToast 
  } = useStore();

  const product = getProductBySlug(slug);

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [pincode, setPincode] = useState('');
  const [pincodeResult, setPincodeResult] = useState<PincodeCheckResult | null>(null);
  const [isCheckingPincode, setIsCheckingPincode] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);

  // Review form states
  const [reviewName, setReviewName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [isReviewFormOpen, setIsReviewFormOpen] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedSize(product.sizes[0] || 'M');
      setSelectedColor(product.colors[0]?.name || 'Standard');
      setSelectedImage(0);
    }
  }, [product]);

  useEffect(() => {
    if (user?.name && !reviewName) {
      setReviewName(user.name);
    }
  }, [user, reviewName]);

  if (!catalogReady) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center">
        <p className="text-xs uppercase font-bold tracking-widest text-neutral-400 animate-pulse">
          Loading Garment Details...
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h2 className="text-2xl font-bold">Product Not Found</h2>
        <Link href="/shop" className="btn-red mt-4 inline-block">
          Return to Shop
        </Link>
      </div>
    );
  }

  const isFavorited = isInWishlist(product.id);
  const productReviews = getProductReviews(product.id);
  const myPendingReviews = getMyProductReviews(product.id);
  const ratingStats = getProductRatingStats(product.id);
  const hasPurchasedProduct = Boolean(
    user?.email &&
      orders.some(
        (o) =>
          o.orderStatus !== 'Cancelled' &&
          o.orderStatus !== 'Returned' &&
          o.customer?.email?.toLowerCase() === user.email.toLowerCase() &&
          o.items.some((item) => item.productId === product.id)
      )
  );
  const relatedProducts = products
    .filter((p) => p.category === product.category && p.id !== product.id)
    .slice(0, 4);

  const handleAddToCart = () => {
    addToCart(product, selectedSize, selectedColor, quantity);
  };

  const handleBuyNow = () => {
    const added = addToCart(product, selectedSize, selectedColor, quantity);
    if (!added) return;
    router.push('/checkout');
  };

  const checkPincodeDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pincode.replace(/\D/g, '').slice(0, 6);
    if (!/^[1-9][0-9]{5}$/.test(clean)) {
      showToast('Please enter a valid 6-digit Indian PIN code', 'error');
      return;
    }
    setIsCheckingPincode(true);
    try {
      const subtotalForItem = (product?.price || 0) * quantity;
      const res = await fetch(
        `/api/delivery/check-pincode?pincode=${encodeURIComponent(clean)}&subtotal=${subtotalForItem}`,
        { cache: 'no-store' }
      );
      const data: PincodeCheckResult = await res.json();
      setPincodeResult(data);
    } catch {
      showToast('Could not check PIN code serviceability right now', 'error');
    } finally {
      setIsCheckingPincode(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingReview) return;
    if (!user) {
      showToast('Please sign in to submit a customer review', 'error');
      return;
    }
    if (!reviewName.trim() || !reviewTitle.trim() || !reviewComment.trim()) {
      showToast('Please fill out all review fields', 'error');
      return;
    }
    setIsSubmittingReview(true);
    try {
      const result = await addReview({
        productId: product.id,
        userName: reviewName,
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      if (result.ok) {
        setReviewName(user?.name || '');
        setReviewRating(5);
        setReviewTitle('');
        setReviewComment('');
        setIsReviewFormOpen(false);
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="bg-white min-h-screen">
      {/* Breadcrumb Navigation */}
      <div className="bg-neutral-50 border-b border-neutral-200 py-3 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center gap-2 text-xs text-neutral-500 font-medium">
          <Link href="/" className="hover:text-brand-red">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/shop" className="hover:text-brand-red">Shop</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href={`/shop?category=${product.category}`} className="capitalize hover:text-brand-red">
            {product.category.replace('-', ' ')}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-brand-black font-semibold truncate max-w-xs">{product.name}</span>
        </div>
      </div>

      {/* Main Product Layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
          
          {/* Left Column: Image Gallery (7 cols) */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
            {/* Thumbnails */}
            <div className="flex sm:flex-col gap-3 overflow-x-auto sm:overflow-y-auto shrink-0 pb-2 sm:pb-0 sm:w-20">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImage(idx)}
                  className={`relative w-16 sm:w-20 aspect-[3/4] bg-neutral-100 overflow-hidden border-2 transition-all shrink-0 ${
                    selectedImage === idx ? 'border-brand-red ring-1 ring-brand-red' : 'border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  <Image src={img} alt={`View ${idx + 1}`} fill className="object-cover" />
                </button>
              ))}
            </div>

            {/* Main Image View */}
            <div className="relative aspect-[3/4] w-full bg-neutral-100 overflow-hidden border border-neutral-200 shadow-sm">
              <Image
                src={product.images[selectedImage] || product.images[0]}
                alt={product.name}
                fill
                priority
                className="object-cover"
              />
              {product.discountPercentage && product.discountPercentage > 0 && (
                <span className="absolute top-4 left-4 bg-brand-red text-white text-xs font-black uppercase tracking-wider px-2.5 py-1">
                  -{product.discountPercentage}% OFF
                </span>
              )}
            </div>
          </div>

          {/* Right Column: Product Info & Actions (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-start">
            {/* Category & Rating */}
            <div className="flex items-center justify-between text-xs text-neutral-500 uppercase tracking-widest mb-1.5">
              <span className="font-semibold text-brand-red">{product.category.replace('-', ' ')}</span>
              <a href="#reviews" className="flex items-center gap-1.5 font-bold hover:opacity-80 transition-opacity">
                <Star className={`w-4 h-4 ${ratingStats.reviewCount > 0 ? 'text-amber-500 fill-amber-500' : 'text-neutral-300'}`} />
                {ratingStats.reviewCount > 0 ? (
                  <>
                    <span className="text-neutral-900">{ratingStats.rating.toFixed(1)}</span>
                    <span className="text-neutral-400 font-normal">
                      ({ratingStats.reviewCount} {ratingStats.reviewCount === 1 ? 'review' : 'reviews'})
                    </span>
                  </>
                ) : (
                  <span className="text-neutral-400 font-normal normal-case">No reviews yet</span>
                )}
              </a>
            </div>

            {/* Title */}
            <h1 className="text-2xl sm:text-3xl font-black text-brand-black uppercase tracking-tight font-display leading-tight">
              {product.name}
            </h1>

            {/* Pricing Box */}
            <div className="mt-4 pb-4 border-b border-neutral-200 flex items-baseline gap-3">
              <span className="text-3xl font-black text-brand-black">
                {formatPrice(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-base text-neutral-400 line-through">
                  {formatPrice(product.originalPrice)}
                </span>
              )}
              {product.discountPercentage && (
                <span className="text-xs bg-brand-red text-white font-bold px-2 py-0.5 uppercase tracking-wider">
                  Save {product.discountPercentage}%
                </span>
              )}
              <span className="text-[11px] text-neutral-500 ml-auto font-medium">
                (Inclusive of all taxes)
              </span>
            </div>

            {/* Description */}
            <p className="mt-4 text-xs sm:text-sm text-neutral-600 leading-relaxed font-light">
              {product.description}
            </p>

            {/* Fabric & Composition */}
            <div className="mt-4 p-3 bg-neutral-50 border border-neutral-200 text-xs">
              <span className="font-bold uppercase tracking-wider text-brand-black">Textile Composition: </span>
              <span className="text-neutral-700 font-medium">{product.fabric}</span>
            </div>

            {/* Color Selection */}
            <div className="mt-6">
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold uppercase tracking-wider text-brand-black">
                  Color: <span className="text-neutral-500 font-normal">{selectedColor}</span>
                </label>
              </div>
              <div className="flex items-center gap-3">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    onClick={() => setSelectedColor(c.name)}
                    title={c.name}
                    style={{ backgroundColor: c.hex }}
                    className={`w-8 h-8 rounded-full border-2 transition-transform relative ${
                      selectedColor === c.name
                        ? 'ring-2 ring-brand-red ring-offset-2 scale-110 border-white'
                        : 'border-neutral-300 hover:scale-105'
                    }`}
                  >
                    {selectedColor === c.name && (
                      <Check className={`w-4 h-4 absolute inset-0 m-auto ${c.hex === '#FFFFFF' ? 'text-black' : 'text-white'}`} />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection */}
            <div className="mt-6">
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold uppercase tracking-wider text-brand-black">
                  Select Size: <span className="text-neutral-500 font-normal">{selectedSize}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsSizeGuideOpen(true)}
                  className="text-xs text-brand-red hover:underline font-bold uppercase tracking-wider flex items-center gap-1"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>Size Chart</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[48px] py-2 px-3 text-xs font-bold uppercase border transition-all ${
                      selectedSize === size
                        ? 'border-brand-black bg-brand-black text-white shadow-sm'
                        : 'border-neutral-300 text-neutral-800 hover:border-neutral-500 bg-white'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity Selector & Stock Info */}
            <div className="mt-6 flex items-center gap-4">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-black">
                Qty:
              </span>
              <div className="flex items-center border border-neutral-300">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="px-3 py-1.5 text-neutral-600 hover:bg-neutral-100 font-bold"
                >
                  -
                </button>
                <span className="px-4 py-1.5 text-xs font-bold text-neutral-900">{quantity}</span>
                <button
                  onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                  className="px-3 py-1.5 text-neutral-600 hover:bg-neutral-100 font-bold"
                >
                  +
                </button>
              </div>
              <span className="text-xs text-green-700 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Ready for dispatch ({product.stock} left)
              </span>
            </div>

            {/* CTAs: Add to Cart & Buy Now */}
            <div className="mt-8 space-y-3">
              <div className="flex gap-3">
                <button
                  onClick={handleAddToCart}
                  className="flex-1 btn-red py-4 flex items-center justify-center gap-2 text-sm shadow-md"
                >
                  <ShoppingBag className="w-4 h-4" /> Add to Cart
                </button>

                <button
                  onClick={() => toggleWishlist(product.id)}
                  className={`p-4 border transition-colors flex items-center justify-center ${
                    isFavorited
                      ? 'border-brand-red bg-brand-red text-white'
                      : 'border-neutral-300 text-neutral-700 hover:border-brand-red hover:text-brand-red'
                  }`}
                  title={isFavorited ? 'In your Wishlist' : 'Add to Wishlist'}
                >
                  <Heart className={`w-5 h-5 ${isFavorited ? 'fill-white' : ''}`} />
                </button>
              </div>

              <button
                onClick={handleBuyNow}
                className="w-full btn-black py-4 text-sm font-bold uppercase tracking-wider"
              >
                Instant Buy Now &rarr;
              </button>
            </div>

            {/* PIN Code Delivery Availability Checker */}
            <div className="mt-8 pt-6 border-t border-neutral-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black mb-2 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-brand-red" /> Check Courier Availability to Your PIN Code
              </h4>
              <form onSubmit={checkPincodeDelivery} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit PIN code (e.g. 600001)"
                  className="min-w-0 flex-1 border border-neutral-300 px-3 py-2 text-xs focus:outline-none focus:border-brand-black font-mono"
                />
                <button
                  type="submit"
                  disabled={isCheckingPincode}
                  className="btn-outline py-2 px-4 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isCheckingPincode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{isCheckingPincode ? 'Checking...' : 'Check'}</span>
                </button>
              </form>
              {pincodeResult && (
                <div className="mt-3 p-3 border border-neutral-200 bg-neutral-50 text-xs space-y-2">
                  <div className="flex items-start gap-2 font-semibold text-brand-black">
                    {pincodeResult.overallStatus === 'verified_available' ? (
                      <Check className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <span>{pincodeResult.message}</span>
                  </div>
                  {pincodeResult.couriers.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-neutral-200">
                      {pincodeResult.couriers.map((c) => (
                        <div key={c.code} className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-neutral-800">{c.displayName}</span>
                          {c.verificationStatus === 'verified_available' ? (
                            <span className="text-green-700 font-semibold">
                              Verified available •{' '}
                              {c.freeShippingApplied ? 'FREE' : formatPrice(c.finalCharge)}
                              {c.estimatedDays ? ` (${c.estimatedDays})` : ''}
                            </span>
                          ) : c.verificationStatus === 'not_serviceable' ? (
                            <span className="text-red-600 font-semibold">Not serviceable</span>
                          ) : (
                            <span className="text-amber-700 font-medium">Availability not verified</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Features & Guarantees */}
            <div className="mt-6 pt-6 border-t border-neutral-200 grid grid-cols-3 gap-3 text-center text-[10px] text-neutral-600">
              <div className="p-2 bg-neutral-50 border border-neutral-200">
                <Truck className="w-4 h-4 text-brand-red mx-auto mb-1" />
                <span className="font-bold text-neutral-900 block">Free Courier Shipping</span>
                <span>
                  {shippingSettings.freeShippingEnabled
                    ? formatThresholdRuleLabel(
                        shippingSettings.freeShippingThreshold,
                        shippingSettings.thresholdOperator
                      ).replace('Free courier shipping on orders ', '')
                    : 'Standard courier rates'}
                </span>
              </div>
              <div className="p-2 bg-neutral-50 border border-neutral-200">
                <RotateCcw className="w-4 h-4 text-brand-red mx-auto mb-1" />
                <span className="font-bold text-neutral-900 block">Returns Policy</span>
                <span>
                  {siteSettings.returnWindowDays != null
                    ? `${siteSettings.returnWindowDays}-day return window`
                    : 'See Returns Policy'}
                </span>
              </div>
              <div className="p-2 bg-neutral-50 border border-neutral-200">
                <ShieldCheck className="w-4 h-4 text-brand-red mx-auto mb-1" />
                <span className="font-bold text-neutral-900 block">In-Store Collection</span>
                <span>Self-collect within {shippingSettings.pickupRadiusKm} KM</span>
              </div>
            </div>
          </div>
        </div>

        {/* Product Details & Specifications */}
        <div className="mt-16 pt-10 border-t border-neutral-200">
          <h3 className="text-xl font-black uppercase tracking-tight text-brand-black mb-6 border-l-4 border-brand-red pl-3">
            Garment Engineering & Specifications
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">Key Features</h4>
              <ul className="space-y-2 text-xs text-neutral-600">
                {product.details.map((detail, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-brand-red shrink-0 mt-0.5" />
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">Care Instructions</h4>
              <ul className="space-y-2 text-xs text-neutral-600">
                <li className="flex items-center gap-2">• Machine wash gentle in cold water inside out</li>
                <li className="flex items-center gap-2">• Do not bleach or use heavy optical brighteners</li>
                <li className="flex items-center gap-2">• Tumble dry low or dry flat in shade</li>
                <li className="flex items-center gap-2">• Warm iron on reverse side if required</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Customer Reviews Section */}
        <div id="reviews" className="mt-16 pt-10 border-t border-neutral-200 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-xl font-black uppercase tracking-tight text-brand-black border-l-4 border-brand-red pl-3">
                Customer Reviews ({ratingStats.reviewCount})
              </h3>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex text-amber-500">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        ratingStats.reviewCount > 0 && i < Math.round(ratingStats.rating)
                          ? 'fill-amber-500'
                          : 'text-neutral-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-bold text-neutral-900">
                  {ratingStats.reviewCount > 0
                    ? `${ratingStats.rating.toFixed(1)} out of 5 stars`
                    : 'No ratings yet for this garment'}
                </span>
              </div>
            </div>

            <button
              onClick={() => setIsReviewFormOpen(!isReviewFormOpen)}
              className="btn-outline text-xs py-2.5 px-5 font-bold uppercase"
            >
              {isReviewFormOpen ? 'Cancel Review' : 'Write a Review'}
            </button>
          </div>

          {/* Per-product rating distribution */}
          {productReviews.length > 0 && (
            <div className="mb-8 p-4 sm:p-5 bg-neutral-50 border border-neutral-200 max-w-md space-y-1.5 text-xs">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = productReviews.filter((r) => r.rating === star).length;
                const pct = Math.round((count / productReviews.length) * 100);
                return (
                  <div key={star} className="flex items-center gap-3">
                    <span className="w-8 font-bold text-neutral-700 flex items-center gap-1">
                      {star} <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    </span>
                    <div className="flex-1 h-2 bg-neutral-200 overflow-hidden">
                      <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right text-neutral-500">{count}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Review submission form */}
          {isReviewFormOpen && (
            !user ? (
              <div className="mb-10 p-6 bg-neutral-50 border border-neutral-300 max-w-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-brand-red shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                      Sign In Required to Submit a Review
                    </h4>
                    <p className="text-xs text-neutral-600 mt-1">
                      Only signed-in customers can submit real reviews. Every review is verified and undergoes moderation before publishing.
                    </p>
                  </div>
                </div>
                <Link
                  href="/account"
                  className="btn-red py-2.5 px-5 text-xs font-bold uppercase whitespace-nowrap text-center"
                >
                  Sign In / Register
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmitReview} className="mb-10 p-6 bg-neutral-50 border border-neutral-300 space-y-4 max-w-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                    Share Your Experience with {product.name}
                  </h4>
                  {hasPurchasedProduct && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-green-100 text-green-800 border border-green-200">
                      Verified Buyer Order Matched
                    </span>
                  )}
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    All customer reviews undergo moderation review before appearing publicly or counting toward ratings.
                  </span>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Overall Rating
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setReviewRating(star)}
                        className="p-1 text-amber-500"
                      >
                        <Star className={`w-6 h-6 ${star <= reviewRating ? 'fill-amber-500' : 'text-neutral-300'}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-brand-black block mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={reviewName}
                      onChange={(e) => setReviewName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full border border-neutral-300 p-2.5 text-xs bg-white focus:outline-none focus:border-brand-black"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-brand-black block mb-1">
                      Review Title
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={120}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="Perfect fit and luxurious fabric"
                      className="w-full border border-neutral-300 p-2.5 text-xs bg-white focus:outline-none focus:border-brand-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-brand-black block mb-1">
                    Detailed Feedback
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={4}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Describe the fabric feel, sizing, drape, and overall impressions..."
                    className="w-full border border-neutral-300 p-2.5 text-xs bg-white focus:outline-none focus:border-brand-black"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="btn-red py-2.5 px-6 text-xs disabled:opacity-50"
                >
                  {isSubmittingReview ? 'Submitting...' : 'Submit Review for Approval'}
                </button>
              </form>
            )
          )}

          {/* Customer's own pending / rejected submissions */}
          {myPendingReviews.length > 0 && (
            <div className="mb-8 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                Your Pending / Moderated Submissions (Only Visible to You)
              </h4>
              {myPendingReviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`p-4 border ${
                    rev.status === 'rejected'
                      ? 'bg-red-50/60 border-red-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 ${
                          rev.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-200/80 text-amber-950'
                        }`}
                      >
                        {rev.status === 'rejected' ? 'Not Approved' : 'Pending Approval'}
                      </span>
                      <div className="flex text-amber-500">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${i < rev.rating ? 'fill-amber-500' : 'text-neutral-300'}`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-brand-black">{rev.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Withdraw and delete your submitted review?')) {
                          deleteReview(rev.id);
                        }
                      }}
                      className="text-[11px] font-bold uppercase text-neutral-500 hover:text-brand-red flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Withdraw
                    </button>
                  </div>
                  <p className="text-xs text-neutral-700 leading-relaxed">{rev.comment}</p>
                  {rev.adminNote && (
                    <p className="text-[11px] text-neutral-600 mt-2 border-t border-neutral-200/70 pt-2">
                      <strong className="uppercase">Moderator Note:</strong> {rev.adminNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Approved public reviews list */}
          <div className="space-y-4">
            {productReviews.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4">
                No approved reviews yet for {product.name}. Be the first to submit a review after signing in!
              </p>
            ) : (
              productReviews.map((rev) => (
                <div key={rev.id} className="p-5 bg-neutral-50 border border-neutral-200">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="flex text-amber-500">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${i < rev.rating ? 'fill-amber-500' : 'text-neutral-300'}`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-brand-black">{rev.title}</span>
                    </div>
                    <span className="text-[11px] text-neutral-400">{rev.createdAt}</span>
                  </div>

                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {rev.comment}
                  </p>

                  <div className="mt-3 flex items-center gap-2 text-[11px] text-neutral-500">
                    <span className="font-semibold text-neutral-900">{rev.userName}</span>
                    {rev.verifiedPurchase && (
                      <span className="text-green-700 font-semibold flex items-center gap-1">
                        • Verified Buyer
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Related Products Carousel / Grid */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 pt-10 border-t border-neutral-200">
            <div className="flex justify-between items-end mb-8">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-red block mb-1">
                  Complete The Look
                </span>
                <h3 className="text-2xl font-black uppercase tracking-tight text-brand-black">
                  Related Recommendations
                </h3>
              </div>
              <Link href={`/shop?category=${product.category}`} className="text-xs font-bold uppercase text-brand-red hover:underline">
                View Entire Collection &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Size Guide Modal */}
      {isSizeGuideOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsSizeGuideOpen(false)} />
          <div className="relative bg-white w-full max-w-2xl p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight text-brand-black">
                  B2B Mens Wear Standard Size Chart
                </h3>
                <p className="text-xs text-neutral-500">Measurements in inches and centimeters</p>
              </div>
              <button onClick={() => setIsSizeGuideOpen(false)}>
                <X className="w-5 h-5 text-neutral-500 hover:text-black" />
              </button>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-neutral-900 text-white uppercase text-[10px] tracking-wider">
                    <th className="p-3 border border-neutral-800">Size</th>
                    <th className="p-3 border border-neutral-800">Chest (Inches)</th>
                    <th className="p-3 border border-neutral-800">Shoulder (Inches)</th>
                    <th className="p-3 border border-neutral-800">Length (Inches)</th>
                    <th className="p-3 border border-neutral-800">Waist (Inches)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 font-medium">
                  <tr>
                    <td className="p-3 font-bold bg-neutral-50 border">S</td>
                    <td className="p-3 border">38&quot; (96 cm)</td>
                    <td className="p-3 border">17.5&quot; (44 cm)</td>
                    <td className="p-3 border">28&quot; (71 cm)</td>
                    <td className="p-3 border">30&quot; - 32&quot;</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold bg-neutral-50 border">M</td>
                    <td className="p-3 border">40&quot; (102 cm)</td>
                    <td className="p-3 border">18.2&quot; (46 cm)</td>
                    <td className="p-3 border">29&quot; (74 cm)</td>
                    <td className="p-3 border">32&quot; - 34&quot;</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold bg-neutral-50 border">L</td>
                    <td className="p-3 border">42&quot; (107 cm)</td>
                    <td className="p-3 border">19.0&quot; (48 cm)</td>
                    <td className="p-3 border">30&quot; (76 cm)</td>
                    <td className="p-3 border">34&quot; - 36&quot;</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold bg-neutral-50 border">XL</td>
                    <td className="p-3 border">44&quot; (112 cm)</td>
                    <td className="p-3 border">19.8&quot; (50 cm)</td>
                    <td className="p-3 border">31&quot; (79 cm)</td>
                    <td className="p-3 border">36&quot; - 38&quot;</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold bg-neutral-50 border">XXL</td>
                    <td className="p-3 border">46&quot; (117 cm)</td>
                    <td className="p-3 border">20.5&quot; (52 cm)</td>
                    <td className="p-3 border">32&quot; (81 cm)</td>
                    <td className="p-3 border">38&quot; - 40&quot;</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-6 p-4 bg-neutral-50 text-xs text-neutral-600 border border-neutral-200">
              <strong className="text-black uppercase">Tailor&apos;s Fit Note:</strong> All B2B garments are cut in a contemporary tailored fit. If you prefer a relaxed streetwear drape, we recommend ordering one size up.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
