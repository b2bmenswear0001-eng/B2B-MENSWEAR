'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { AdminShippingManager } from '@/components/admin/AdminShippingManager';
import { AdminStorePickupManager } from '@/components/admin/AdminStorePickupManager';
import { AdminThemeHeroManager } from '@/components/admin/AdminThemeHeroManager';
import { AdminShipmentModal } from '@/components/admin/AdminShipmentModal';
import { apiRequest } from '@/lib/apiClient';
import { getAutoPaymentBadge, getAutoRefundChannelShortLabel, isManualRefundState } from '@/lib/orderStatus';
import { Product, Category, Banner, Order, ReviewStatus } from '@/types';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { uploadImageToStorage } from '@/lib/storage';
import {
  BarChart3,
  Package,
  ShoppingBag,
  Users,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Search,
  TrendingUp,
  ArrowUpRight,
  DollarSign,
  Filter,
  ShieldAlert,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  RefreshCw,
  Lock,
  LogOut,
  Star,
  MessageSquare,
  Truck,
  MapPin,
  CreditCard,
  Images,
  Palette,
  PhoneCall,
  RotateCcw
} from 'lucide-react';

export default function AdminPage() {
  const { 
    products, 
    addProduct, 
    updateProduct, 
    deleteProduct, 
    categories, 
    addCategory, 
    updateCategory, 
    deleteCategory, 
    updateOrderStatus, 
    banners, 
    updateBanner,
    addBanner,
    deleteBanner, 
    reviews,
    moderateReview,
    refreshAdminReviews,
    deleteReview,
    getProductRatingStats,
    user,
    authReady,
    isAdmin,
    adminAuthReady,
    refreshAdminSession,
    login,
    completeAuthSession,
    logout,
    sendPasswordResetEmail,
    formatPrice,
    showToast 
  } = useStore();

  const [activeTab, setActiveTab] = useState<
    'analytics' | 'theme' | 'products' | 'orders' | 'shipping' | 'pickup' | 'categories' | 'banners' | 'reviews' | 'media'
  >('analytics');
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [selectedShipmentOrder, setSelectedShipmentOrder] = useState<Order | null>(null);
  const [refundModalOrder, setRefundModalOrder] = useState<Order | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('');
  const [refundReferenceInput, setRefundReferenceInput] = useState('');
  const [refundModeInput, setRefundModeInput] = useState<'gateway' | 'manual_gpay' | 'manual_cash' | 'manual_bank'>('gateway');
  const [confirmWithoutReceipt, setConfirmWithoutReceipt] = useState(false);
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
  const [syncingRefundOrderId, setSyncingRefundOrderId] = useState<string | null>(null);
  const [stoppingCashfreeOrderId, setStoppingCashfreeOrderId] = useState<string | null>(null);

  // Return Review & Photo Preview Modals
  const [returnReviewOrder, setReturnReviewOrder] = useState<Order | null>(null);
  const [returnReviewAction, setReturnReviewAction] = useState<'approve' | 'reject' | 'mark_received'>('approve');
  const [returnAdminNoteInput, setReturnAdminNoteInput] = useState('');
  const [isSubmittingReturnReview, setIsSubmittingReturnReview] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<{
    razorpay: { active: boolean; message: string; missingKeys: string[]; publicConfig?: { keyId?: string } };
    cashfree: { active: boolean; message: string; missingKeys: string[]; publicConfig?: { environment?: string } };
  } | null>(null);
  const [prodReadiness, setProdReadiness] = useState<{
    cashfree: {
      environment: 'sandbox' | 'production';
      configured: boolean;
      keyModeMatchesEnvironment: boolean;
      mismatchReason: string | null;
      hasDistinctWebhookSecret: boolean;
      webhookVerificationReady: boolean;
      active: boolean;
    };
    siteUrl: string;
    httpsSiteUrl: boolean;
    webhookUrl: string;
    serviceRoleConfigured: boolean;
    resendConfigured: boolean;
    resendFromEmail: string;
  } | null>(null);
  
  // Product Search & Filter
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [reviewProductFilter, setReviewProductFilter] = useState('all');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | ReviewStatus>('all');
  const [moderatingReviewId, setModeratingReviewId] = useState<string | null>(null);
  const [isRefreshingReviews, setIsRefreshingReviews] = useState(false);

  // Product Modal (Add / Edit)
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodFabric, setProdFabric] = useState('');
  const [prodCategory, setProdCategory] = useState('t-shirts');
  const [prodPrice, setProdPrice] = useState('1499');
  const [prodOriginalPrice, setProdOriginalPrice] = useState('2499');
  const [prodStock, setProdStock] = useState('25');
  const [prodImages, setProdImages] = useState<string>('');
  const [prodSizes, setProdSizes] = useState<string>('S, M, L, XL');
  const [prodIsNew, setProdIsNew] = useState(true);
  const [prodIsBestSeller, setProdIsBestSeller] = useState(false);
  const [prodIsFeatured, setProdIsFeatured] = useState(true);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Banner Modal
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [banTitle, setBanTitle] = useState('');
  const [banSubtitle, setBanSubtitle] = useState('');
  const [banBadge, setBanBadge] = useState('');
  const [banCtaText, setBanCtaText] = useState('Shop Now');
  const [banCtaLink, setBanCtaLink] = useState('/shop');
  const [banImage, setBanImage] = useState('');
  const [banIsActive, setBanIsActive] = useState(true);
  const [isUploadingBannerImage, setIsUploadingBannerImage] = useState(false);

  // Category Modal
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  // Media Library (Supabase Storage browser)
  interface MediaFile {
    name: string;
    path: string;
    folder: string;
    size: number;
    createdAt: string;
    url: string;
  }
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [isMediaUploading, setIsMediaUploading] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'inuse' | 'unused'>('all');
  const [isDeletingUnused, setIsDeletingUnused] = useState(false);

  // Paths inside product-images bucket referenced by products, banners, categories
  const referencedImagePaths = React.useMemo(() => {
    const set = new Set<string>();
    const addUrl = (url?: string) => {
      if (!url) return;
      const m = url.match(/product-images\/([^?]+)/);
      if (m) set.add(decodeURIComponent(m[1]));
    };
    products.forEach((p) => (p.images || []).forEach(addUrl));
    banners.forEach((b) => addUrl(b.image));
    categories.forEach((c) => addUrl(c.image));
    return set;
  }, [products, banners, categories]);

  const isMediaInUse = (path: string) => referencedImagePaths.has(path);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatImage, setNewCatImage] = useState('');
  const [newCatFeatured, setNewCatFeatured] = useState(true);
  const [newCatIsActive, setNewCatIsActive] = useState(true);
  const [isUploadingCategoryImage, setIsUploadingCategoryImage] = useState(false);
  const [catPreviewError, setCatPreviewError] = useState(false);

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (!isSupabaseConfigured() || !supabase) {
      showToast('Supabase storage is not configured', 'error');
      e.target.value = '';
      return;
    }

    setIsUploadingImages(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop() || 'jpg';
        const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await supabase.storage
          .from('product-images')
          .upload(path, file, { upsert: false });
        if (error) throw error;
        const { data } = supabase.storage.from('product-images').getPublicUrl(path);
        uploadedUrls.push(data.publicUrl);
      }

      setProdImages((prev) => {
        const existing = prev.split(',').map((s) => s.trim()).filter(Boolean);
        return [...existing, ...uploadedUrls].join(', ');
      });
      showToast(`${uploadedUrls.length} photo(s) uploaded to Supabase Storage`, 'success');
    } catch (err: any) {
      console.error('Image upload failed:', err);
      showToast(err?.message || 'Image upload failed', 'error');
    } finally {
      setIsUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleBannerImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingBannerImage(true);
    try {
      const url = await uploadImageToStorage(file, 'banners');
      setBanImage(url);
      showToast('Banner image uploaded', 'success');
    } catch (err: any) {
      console.error('Banner image upload failed:', err);
      showToast(err?.message || 'Image upload failed', 'error');
    } finally {
      setIsUploadingBannerImage(false);
    }
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingCategoryImage(true);
    try {
      const url = await uploadImageToStorage(file, 'categories');
      setNewCatImage(url);
      setCatPreviewError(false);
      showToast('Category preview image uploaded', 'success');
    } catch (err: any) {
      console.error('Category image upload failed:', err);
      showToast(err?.message || 'Image upload failed', 'error');
    } finally {
      setIsUploadingCategoryImage(false);
    }
  };

  const handleCloseCategoryModal = () => {
    setIsCategoryModalOpen(false);
    setEditingCategoryId(null);
    setCatPreviewError(false);
  };

  const handleOpenNewCategory = () => {
    setEditingCategoryId(null);
    setNewCatName('');
    setNewCatSlug('');
    setNewCatDesc('');
    setNewCatImage('');
    setNewCatFeatured(true);
    setNewCatIsActive(true);
    setCatPreviewError(false);
    setIsCategoryModalOpen(true);
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategoryId(cat.id);
    setNewCatName(cat.name);
    setNewCatSlug(cat.slug);
    setNewCatDesc(cat.description);
    setNewCatImage(cat.image);
    setNewCatFeatured(Boolean(cat.featured));
    setNewCatIsActive(cat.isActive !== false);
    setCatPreviewError(false);
    setIsCategoryModalOpen(true);
  };

  const loadMediaFiles = async () => {
    if (!isSupabaseConfigured() || !supabase) return;
    setMediaLoading(true);
    try {
      const bucket = supabase.storage.from('product-images');
      const root = await bucket.list('', { limit: 1000 });
      if (root.error) throw root.error;

      const items: MediaFile[] = [];
      const pushFiles = (prefix: string, files: any[]) => {
        for (const f of files) {
          if (f.id === null) continue; // folder placeholder
          const path = prefix ? `${prefix}/${f.name}` : f.name;
          items.push({
            name: f.name,
            path,
            folder: prefix || 'root',
            size: f.metadata?.size ?? 0,
            createdAt: f.created_at || f.updated_at || '',
            url: bucket.getPublicUrl(path).data.publicUrl,
          });
        }
      };

      const rootItems = root.data ?? [];
      pushFiles('', rootItems);
      for (const folder of rootItems.filter((i: any) => i.id === null)) {
        const sub = await bucket.list(folder.name, { limit: 1000 });
        if (!sub.error) pushFiles(folder.name, sub.data ?? []);
      }
      setMediaFiles(items);
    } catch (err: any) {
      console.error('Failed to load media library:', err);
      showToast('Failed to load media library', 'error');
    } finally {
      setMediaLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'media') loadMediaFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;
    if (!isSupabaseConfigured() || !supabase) {
      showToast('Supabase storage is not configured', 'error');
      return;
    }
    setIsMediaUploading(true);
    try {
      const bucket = supabase.storage.from('product-images');
      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop() || 'jpg';
        const path = `library/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await bucket.upload(path, file, { upsert: false });
        if (error) throw error;
      }
      showToast(`${files.length} file(s) uploaded`, 'success');
      await loadMediaFiles();
    } catch (err: any) {
      console.error('Media upload failed:', err);
      showToast(err?.message || 'Upload failed', 'error');
    } finally {
      setIsMediaUploading(false);
    }
  };

  const handleDeleteMediaFile = async (path: string) => {
    if (!supabase) return;
    if (!confirm(`Delete "${path}" from storage? This cannot be undone.`)) return;
    const { error } = await supabase.storage.from('product-images').remove([path]);
    if (error) {
      showToast(error.message || 'Delete failed', 'error');
      return;
    }
    setMediaFiles((prev) => prev.filter((f) => f.path !== path));
    showToast('File deleted', 'success');
  };

  const handleDeleteUnusedMedia = async () => {
    if (!supabase) return;
    const unused = mediaFiles.filter((f) => !isMediaInUse(f.path));
    if (unused.length === 0) {
      showToast('No unused files found', 'info');
      return;
    }
    if (!confirm(`Delete ${unused.length} unused file(s) from storage? This cannot be undone.`)) return;
    setIsDeletingUnused(true);
    try {
      const { error } = await supabase.storage
        .from('product-images')
        .remove(unused.map((f) => f.path));
      if (error) throw error;
      setMediaFiles((prev) => prev.filter((f) => isMediaInUse(f.path)));
      showToast(`${unused.length} unused file(s) deleted`, 'success');
    } catch (err: any) {
      console.error('Bulk delete failed:', err);
      showToast(err?.message || 'Delete failed', 'error');
    } finally {
      setIsDeletingUnused(false);
    }
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTitle || !banImage) {
      showToast('Banner title and image are required', 'error');
      return;
    }
    addBanner({
      title: banTitle,
      subtitle: banSubtitle || 'Discover the new season collection.',
      badge: banBadge || undefined,
      ctaText: banCtaText || 'Shop Now',
      ctaLink: banCtaLink || '/shop',
      image: banImage,
      isActive: banIsActive,
    });
    setIsBannerModalOpen(false);
    setBanTitle('');
    setBanSubtitle('');
    setBanBadge('');
    setBanCtaText('Shop Now');
    setBanCtaLink('/shop');
    setBanImage('');
    setBanIsActive(true);
  };

  // Open Edit Product Modal
  const handleEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdSlug(p.slug);
    setProdDescription(p.description);
    setProdFabric(p.fabric);
    setProdCategory(p.category);
    setProdPrice(String(p.price ?? ''));
    setProdOriginalPrice(p.originalPrice ? String(p.originalPrice) : '');
    setProdStock(String(p.stock ?? 0));
    setProdImages(p.images.join(', '));
    setProdSizes(p.sizes.join(', '));
    setProdIsNew(p.isNew || false);
    setProdIsBestSeller(p.isBestSeller || false);
    setProdIsFeatured(p.isFeatured || false);
    setIsProductModalOpen(true);
  };

  const handleOpenNewProduct = () => {
    setEditingProductId(null);
    setProdName('');
    setProdSlug('');
    setProdDescription('');
    setProdFabric('100% Cotton');
    setProdCategory(categories[0]?.slug || 't-shirts');
    setProdPrice('1499');
    setProdOriginalPrice('2499');
    setProdStock('25');
    setProdImages('');
    setProdSizes('S, M, L, XL');
    setProdIsNew(true);
    setProdIsBestSeller(false);
    setProdIsFeatured(true);
    setIsProductModalOpen(true);
  };

  const parsedPricePreview = Number(prodPrice);
  const parsedOriginalPricePreview = prodOriginalPrice.trim() ? Number(prodOriginalPrice) : 0;
  const computedDiscountPreview =
    Number.isFinite(parsedPricePreview) &&
    parsedPricePreview > 0 &&
    Number.isFinite(parsedOriginalPricePreview) &&
    parsedOriginalPricePreview > parsedPricePreview
      ? Math.round(((parsedOriginalPricePreview - parsedPricePreview) / parsedOriginalPricePreview) * 100)
      : 0;

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProduct) return;

    const numericPrice = Number(prodPrice);
    const numericOriginal = prodOriginalPrice.trim() ? Number(prodOriginalPrice) : undefined;
    const numericStock = prodStock.trim() ? Math.max(0, Math.floor(Number(prodStock))) : 0;

    if (!prodName.trim() || !prodCategory || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      showToast('Please enter a valid garment name, category, and selling price above ₹0', 'error');
      return;
    }

    if (numericOriginal !== undefined && (!Number.isFinite(numericOriginal) || numericOriginal < 0)) {
      showToast('Original MRP must be a valid positive number', 'error');
      return;
    }

    const validOriginal =
      numericOriginal && numericOriginal > 0 ? numericOriginal : undefined;
    const discountPercentage =
      validOriginal && validOriginal > numericPrice
        ? Math.round(((validOriginal - numericPrice) / validOriginal) * 100)
        : 0;

    const imageArray = prodImages.split(',').map((img) => img.trim()).filter(Boolean);
    const sizeArray = prodSizes.split(',').map((s) => s.trim()).filter(Boolean);
    const slug = prodSlug.trim() || prodName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    setIsSavingProduct(true);
    try {
      let savedOk = false;
      if (editingProductId) {
        savedOk = await updateProduct(editingProductId, {
          name: prodName.trim(),
          slug,
          description: prodDescription,
          fabric: prodFabric,
          category: prodCategory,
          price: numericPrice,
          originalPrice: validOriginal,
          discountPercentage,
          stock: numericStock,
          images: imageArray.length > 0 ? imageArray : ['https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80'],
          sizes: sizeArray.length > 0 ? sizeArray : ['M', 'L'],
          isNew: prodIsNew,
          isBestSeller: prodIsBestSeller,
          isFeatured: prodIsFeatured,
        });
      } else {
        const created = await addProduct({
          name: prodName.trim(),
          slug,
          description: prodDescription,
          details: [
            `${prodFabric} construction`,
            'Signature bespoke cut',
            'Reinforced stitching throughout',
            'Dry clean or gentle cycle',
          ],
          fabric: prodFabric,
          category: prodCategory,
          price: numericPrice,
          originalPrice: validOriginal,
          discountPercentage,
          images: imageArray.length > 0 ? imageArray : ['https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80'],
          sizes: sizeArray.length > 0 ? sizeArray : ['S', 'M', 'L', 'XL'],
          colors: [
            { name: 'Onyx Black', hex: '#111111' },
            { name: 'Pure White', hex: '#FFFFFF' },
            { name: 'Crimson Red', hex: '#E50914' },
          ],
          stock: numericStock,
          rating: 0,
          reviewCount: 0,
          isNew: prodIsNew,
          isBestSeller: prodIsBestSeller,
          isFeatured: prodIsFeatured,
        });
        savedOk = Boolean(created);
      }

      if (savedOk) {
        setIsProductModalOpen(false);
      }
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCatName.trim();
    const trimmedImage = newCatImage.trim();
    const slug = (newCatSlug.trim() || trimmedName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!trimmedName || !trimmedImage || !slug) {
      showToast('Please provide a category name and preview picture', 'error');
      return;
    }

    if (categories.some((c) => c.slug === slug && c.id !== editingCategoryId)) {
      showToast('A category with this slug already exists', 'error');
      return;
    }

    const itemCount = products.filter((p) => p.category === slug).length;
    const payload = {
      name: trimmedName,
      slug,
      description: newCatDesc.trim() || 'Exclusive luxury collection for gentlemen.',
      image: trimmedImage,
      itemCount,
      featured: newCatFeatured,
      isActive: newCatIsActive,
    };

    if (editingCategoryId) {
      updateCategory(editingCategoryId, payload);
    } else {
      addCategory(payload);
      setProdCategory(slug);
    }

    handleCloseCategoryModal();
    setNewCatName('');
    setNewCatSlug('');
    setNewCatDesc('');
    setNewCatImage('');
    setNewCatFeatured(true);
    setNewCatIsActive(true);
  };

  const handleOpenRefundModal = (
    order: Order,
    preferredMode?: 'gateway' | 'manual_gpay' | 'manual_cash' | 'manual_bank'
  ) => {
    const isGateway =
      order.paymentProvider === 'cashfree' ||
      order.paymentProvider === 'razorpay' ||
      order.paymentMethod === 'cashfree' ||
      order.paymentMethod === 'razorpay';
    setRefundModalOrder(order);
    setRefundModeInput(preferredMode || (isGateway ? 'gateway' : 'manual_gpay'));
    setRefundAmountInput(String(order.total));
    setRefundReferenceInput(order.refundReference || '');
    setRefundReasonInput(order.returnReason || 'Returned garment verified at store - refund approved');
    setConfirmWithoutReceipt(false);
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModalOrder || isSubmittingRefund) return;

    const amountInr = Number(refundAmountInput);
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > refundModalOrder.total) {
      showToast(`Refund amount must be between ₹1 and ₹${refundModalOrder.total}`, 'error');
      return;
    }

    setIsSubmittingRefund(true);
    try {
      const provider =
        refundModalOrder.paymentProvider === 'razorpay' || refundModalOrder.paymentMethod === 'razorpay'
          ? 'razorpay'
          : 'cashfree';

      const res = await apiRequest<{
        ok?: boolean;
        order?: Order;
        refunded?: boolean;
        refundId?: string;
        status?: string;
        message?: string;
        error?: string;
      }>('/api/admin/payments/refund', {
        method: 'POST',
        body: JSON.stringify({
          orderId: refundModalOrder.id,
          provider,
          mode: refundModeInput,
          amountInr,
          reference: refundReferenceInput.trim(),
          reason: refundReasonInput.trim() || 'Customer return approved',
          stopCashfreeRefund: true,
          confirmWithoutReceipt,
        }),
      });

      if (!res.ok || !res.data.ok) {
        showToast(res.data.error || 'Refund request could not be completed.', 'error');
        return;
      }

      if (res.data.order) {
        const updatedOrder = res.data.order;
        setAdminOrders((prev) =>
          prev.map((row) => (row.id === updatedOrder.id ? updatedOrder : row))
        );
      }

      const isHold = res.data.status === 'ONHOLD';
      showToast(
        res.data.message || `Refund initiated (${res.data.refundId || 'processed'})`,
        isHold ? 'info' : 'success'
      );
      setRefundModalOrder(null);
    } finally {
      setIsSubmittingRefund(false);
    }
  };

  const handleStopCashfreeRefund = async (order: Order) => {
    if (stoppingCashfreeOrderId) return;
    setStoppingCashfreeOrderId(order.id);
    try {
      const res = await apiRequest<{
        ok?: boolean;
        cancelledOnGateway?: boolean;
        order?: Order;
        message?: string;
        error?: string;
      }>('/api/admin/payments/refund', {
        method: 'PUT',
        body: JSON.stringify({
          orderId: order.id,
          remarks: 'Admin stopped pending/on-hold Cashfree refund request',
        }),
      });

      if (res.data?.order) {
        const updatedOrder = res.data.order;
        setAdminOrders((prev) => prev.map((row) => (row.id === updatedOrder.id ? updatedOrder : row)));
      }

      if (!res.ok || !res.data.ok) {
        showToast(
          res.data.error ||
            'Cashfree API could not cancel this refund; you can still settle manually via GPay / Cash.',
          'info'
        );
        return;
      }

      showToast(res.data.message || 'Cashfree refund cancelled cleanly!', 'success');
    } finally {
      setStoppingCashfreeOrderId(null);
    }
  };

  const handleOpenReturnReview = (
    order: Order,
    action: 'approve' | 'reject' | 'mark_received'
  ) => {
    setReturnReviewOrder(order);
    setReturnReviewAction(action);
    setReturnAdminNoteInput(
      action === 'approve'
        ? 'Return approved. Please drop off at our Tenkasi store or send via courier and enter your Return Courier Tracking ID.'
        : action === 'mark_received'
        ? 'Returned garment physically received & verified at store.'
        : ''
    );
  };

  const handleSubmitReturnReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnReviewOrder || isSubmittingReturnReview) return;
    if (returnReviewAction === 'reject' && returnAdminNoteInput.trim().length < 4) {
      showToast('Please enter a brief rejection reason for the customer.', 'error');
      return;
    }

    setIsSubmittingReturnReview(true);
    try {
      const res = await apiRequest<{
        ok?: boolean;
        order?: Order;
        message?: string;
        error?: string;
      }>('/api/admin/returns', {
        method: 'POST',
        body: JSON.stringify({
          orderId: returnReviewOrder.id,
          action: returnReviewAction,
          adminNote: returnAdminNoteInput.trim(),
        }),
      });

      if (!res.ok || !res.data.ok || !res.data.order) {
        showToast(res.data.error || 'Could not update return status.', 'error');
        return;
      }

      const updatedOrder = res.data.order;
      setAdminOrders((prev) =>
        prev.map((row) => (row.id === updatedOrder.id ? updatedOrder : row))
      );
      showToast(res.data.message || 'Return status updated!', 'success');
      setReturnReviewOrder(null);
    } finally {
      setIsSubmittingReturnReview(false);
    }
  };

  const handleSyncRefundStatus = async (order: Order) => {
    if (syncingRefundOrderId) return;
    setSyncingRefundOrderId(order.id);
    try {
      const res = await apiRequest<{
        ok?: boolean;
        order?: Order;
        message?: string;
        error?: string;
      }>(`/api/admin/payments/refund?orderId=${encodeURIComponent(order.id)}`);

      if (!res.ok || !res.data.ok) {
        showToast(res.data.error || 'Could not sync refund status from Cashfree.', 'error');
        return;
      }

      if (res.data.order) {
        const synced = res.data.order;
        setAdminOrders((prev) => prev.map((row) => (row.id === synced.id ? synced : row)));
      }
      showToast(res.data.message || 'Refund status synced from Cashfree', 'info');
    } finally {
      setSyncingRefundOrderId(null);
    }
  };

  // Analytics Metrics Calculation (real orders data only)
  const totalSalesRevenue = adminOrders.reduce((acc, o) => acc + (o.paymentStatus === 'paid' ? o.total : 0), 0);
  const totalOrdersCount = adminOrders.length;
  const avgOrderValue = totalOrdersCount > 0 ? Math.round(adminOrders.reduce((acc, o) => acc + o.total, 0) / totalOrdersCount) : 0;
  const totalCustomersCount = new Set(adminOrders.map((o) => (o.customer?.email || '').toLowerCase()).filter(Boolean)).size;

  // Filtered products list
  const filteredProductsList = products.filter((p) => {
    if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) return false;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q) || p.fabric.toLowerCase().includes(q);
    }
    return true;
  });

  // ---------- Server-Verified Admin Authentication (Supabase Auth + /api/admin/session) ----------
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [auth2faChallengeToken, setAuth2faChallengeToken] = useState('');
  const [auth2faOtpCode, setAuth2faOtpCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isSendingAdminReset, setIsSendingAdminReset] = useState(false);

  const [securityOverview, setSecurityOverview] = useState<{
    require2faAllUsers: boolean;
    stats: { totalUsers: number; usersWith2FA: number; usersPromptDismissed: number };
    resendFromEmail: string;
    isResendSandbox: boolean;
    sitemapUrl: string;
    robotsUrl: string;
  } | null>(null);
  const [isToggling2faPolicy, setIsToggling2faPolicy] = useState(false);

  const adminAuthorized = Boolean(authReady && adminAuthReady && user && isAdmin);

  const loadAdminOrders = async () => {
    const res = await apiRequest<{ orders: Order[] }>('/api/admin/orders');
    if (res.ok && Array.isArray(res.data.orders)) {
      setAdminOrders(res.data.orders);
    }
  };

  useEffect(() => {
    if (!adminAuthorized) {
      setAdminOrders([]);
      setGatewayStatus(null);
      setProdReadiness(null);
      setSecurityOverview(null);
      return;
    }
    loadAdminOrders();
    refreshAdminReviews();
    fetch('/api/payments/status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.providers) setGatewayStatus(d.providers);
      })
      .catch(() => {});
    apiRequest<{ isAdmin: boolean; readiness?: typeof prodReadiness }>('/api/admin/session')
      .then((res) => {
        if (res.ok && res.data?.readiness) setProdReadiness(res.data.readiness);
      })
      .catch(() => {});
    apiRequest<NonNullable<typeof securityOverview> & { ok?: boolean }>('/api/admin/security')
      .then((res) => {
        if (res.ok && res.data?.ok) setSecurityOverview(res.data);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminAuthorized]);

  useEffect(() => {
    if (adminAuthorized && activeTab === 'reviews') {
      refreshAdminReviews();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, adminAuthorized]);

  const handleModerateReview = async (reviewId: string, status: ReviewStatus) => {
    if (moderatingReviewId) return;
    setModeratingReviewId(reviewId);
    try {
      await moderateReview(reviewId, status);
    } finally {
      setModeratingReviewId(null);
    }
  };

  const handleToggleGlobal2fa = async (nextRequired: boolean) => {
    if (isToggling2faPolicy) return;
    setIsToggling2faPolicy(true);
    try {
      const res = await apiRequest<{ ok?: boolean; require2faAllUsers?: boolean; message?: string; error?: string }>(
        '/api/admin/security',
        {
          method: 'POST',
          body: JSON.stringify({ require2faAllUsers: nextRequired }),
        }
      );
      if (res.ok && res.data?.ok) {
        setSecurityOverview((prev) =>
          prev ? { ...prev, require2faAllUsers: Boolean(res.data.require2faAllUsers) } : prev
        );
        showToast(res.data.message || '2F-Verify rollout setting updated!', 'success');
      } else {
        showToast(res.data?.error || 'Could not update 2F-Verify setting.', 'error');
      }
    } finally {
      setIsToggling2faPolicy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setAuthError('Authentication is not configured for this site.');
      return;
    }
    setIsAuthLoading(true);
    setAuthError('');
    setAuthInfo('');

    try {
      if (auth2faChallengeToken) {
        const verifyRes = await fetch('/api/auth/otp/verify-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: authEmail.trim(),
            otp: auth2faOtpCode.trim(),
            challengeToken: auth2faChallengeToken,
            purpose: 'login_2fa',
          }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData?.ok || !verifyData?.session) {
          setAuthError(verifyData?.error || 'Invalid 2F-Verify OTP code.');
          return;
        }
        await completeAuthSession(verifyData.session);
        const verified = await refreshAdminSession(verifyData.session.access_token);
        if (!verified) {
          await supabase.auth.signOut();
          setAuthError('This account is not authorized for portal access.');
          return;
        }
        setAuth2faChallengeToken('');
        setAuth2faOtpCode('');
        setAuthPassword('');
        return;
      }

      const loginRes = await login(authEmail.trim(), authPassword);
      if (!loginRes.success) {
        setAuthError(loginRes.message || 'Invalid credentials or access not authorized.');
        return;
      }

      if (loginRes.requires2FA && loginRes.challengeToken) {
        setAuth2faChallengeToken(loginRes.challengeToken);
        setAuth2faOtpCode('');
        setAuthInfo(loginRes.message);
        return;
      }

      const { data: sessionRes } = await supabase.auth.getSession();
      const verified = await refreshAdminSession(sessionRes?.session?.access_token);
      if (!verified) {
        await supabase.auth.signOut();
        setAuthError('This account is not authorized for portal access.');
        return;
      }
      setAuthPassword('');
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await logout();
    setAdminOrders([]);
  };

  const handleAdminResetPassword = async () => {
    const targetEmail = authEmail.trim();
    if (!targetEmail) {
      setAuthInfo('');
      setAuthError('Enter your registered email address first.');
      return;
    }
    if (isSendingAdminReset) return;
    setIsSendingAdminReset(true);
    setAuthError('');
    setAuthInfo('');
    try {
      const res = await sendPasswordResetEmail(targetEmail);
      if (res.success) {
        setAuthInfo('If an authorized account matches that email, a password reset link has been sent.');
      } else {
        setAuthError(res.message);
      }
    } finally {
      setIsSendingAdminReset(false);
    }
  };

  // ---------- Auth gate ----------
  if (!authReady || (user && !adminAuthReady)) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-red" />
      </div>
    );
  }

  // Signed-in non-admin customers see nothing admin-related at all
  if (user && !isAdmin) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md p-8 sm:p-10 border border-neutral-300 shadow-lg text-center space-y-4">
          <div className="w-12 h-12 bg-neutral-100 text-neutral-700 rounded-full flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black uppercase tracking-tight text-brand-black">
            Page Unavailable
          </h1>
          <p className="text-xs text-neutral-600 leading-relaxed">
            This page is unavailable for your current account.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
            <Link href="/" className="btn-red py-2.5 px-5 text-xs font-bold uppercase tracking-wider">
              Return to Store
            </Link>
            <Link
              href="/account"
              className="border border-neutral-300 py-2.5 px-5 text-xs font-bold uppercase tracking-wider text-brand-black hover:bg-neutral-50"
            >
              My Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md p-8 sm:p-10 border border-neutral-300 shadow-xl">
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-brand-black text-white rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-6 h-6 text-brand-red" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              RESTRICTED PORTAL
            </span>
            <h1 className="text-2xl font-black uppercase tracking-tight text-brand-black">
              Authorized Sign In
            </h1>
            <p className="text-xs text-neutral-500 mt-2">
              Sign in with an authorized account email and password to continue.
            </p>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4 text-xs">
            <div>
              <label className="font-bold uppercase text-brand-black block mb-1">Account Email</label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
              />
            </div>
            {auth2faChallengeToken ? (
              <div className="p-4 bg-amber-50 border border-amber-300 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-900">
                    2F-Verify Email Code Required
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuth2faChallengeToken('');
                      setAuth2faOtpCode('');
                      setAuthInfo('');
                    }}
                    className="text-[10px] font-bold uppercase underline text-neutral-600"
                  >
                    Back
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={auth2faOtpCode}
                  onChange={(e) => setAuth2faOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit 2F-Verify OTP"
                  className="w-full border border-amber-400 p-2.5 bg-white font-mono text-base tracking-[0.35em] text-center font-bold"
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold uppercase text-brand-black">Password</label>
                  <button
                    type="button"
                    onClick={handleAdminResetPassword}
                    disabled={isSendingAdminReset}
                    className="text-[11px] font-bold text-brand-red hover:underline disabled:opacity-50"
                  >
                    {isSendingAdminReset ? 'Sending...' : 'Reset via Email'}
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>
            )}

            {authInfo && (
              <p className="text-green-700 font-semibold text-[11px] bg-green-50 border border-green-200 px-3 py-2">
                {authInfo}
              </p>
            )}

            {authError && (
              <p className="text-brand-red font-semibold text-[11px] bg-red-50 border border-red-200 px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isAuthLoading}
              className="w-full btn-red py-3.5 text-center font-bold uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isAuthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {isAuthLoading ? 'Verifying...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-neutral-200 text-center">
            <Link href="/" className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 hover:text-brand-black">
              &larr; Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-neutral-100 min-h-screen">
      {/* Admin Top Navbar */}
      <div className="bg-brand-black text-white px-4 sm:px-6 lg:px-8 py-4 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center shrink-0" aria-label="B2B MENSWEAR Home">
              <BrandLogo variant="dark" className="h-8 sm:h-9 w-auto" />
            </Link>
            <span className="bg-brand-red text-white text-[10px] font-bold uppercase tracking-widest px-2 py-0.5">
              ADMIN CONTROL PANEL
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="text-neutral-500 hidden sm:inline">{user.email}</span>
            <button
              onClick={handleAdminLogout}
              className="text-neutral-400 hover:text-white flex items-center gap-1 transition-colors"
              title="Sign out of admin panel"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            <Link href="/" className="text-neutral-400 hover:text-white flex items-center gap-1 transition-colors">
              <span>View Live Website</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Admin Dashboard Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Navigation Tabs */}
        <div className="bg-white border border-neutral-200 p-2 mb-8 flex flex-wrap gap-2 text-xs font-bold uppercase tracking-wider shadow-sm">
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'analytics' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-brand-red" />
            <span>Dashboard Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab('theme')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'theme' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <Palette className="w-4 h-4 text-brand-red" />
            <span>Theme &amp; Hero</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'products' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <Package className="w-4 h-4 text-brand-red" />
            <span>Products ({products.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'orders' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <ShoppingBag className="w-4 h-4 text-brand-red" />
            <span>Orders ({adminOrders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('shipping')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'shipping' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <Truck className="w-4 h-4 text-brand-red" />
            <span>Shipping & PIN Codes</span>
          </button>

          <button
            onClick={() => setActiveTab('pickup')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'pickup' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <MapPin className="w-4 h-4 text-brand-red" />
            <span>Store Pickup & Info</span>
          </button>

          <button
            onClick={() => setActiveTab('categories')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'categories' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <Filter className="w-4 h-4 text-brand-red" />
            <span>Categories ({categories.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('banners')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'banners' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <ImageIcon className="w-4 h-4 text-brand-red" />
            <span>Hero Banners</span>
          </button>

          <button
            onClick={() => setActiveTab('reviews')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'reviews' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <MessageSquare className="w-4 h-4 text-brand-red" />
            <span>Reviews ({reviews.length})</span>
            {reviews.filter((r) => r.status === 'pending').length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-black bg-amber-400 text-black rounded-full">
                {reviews.filter((r) => r.status === 'pending').length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('media')}
            className={`px-4 py-2.5 flex items-center gap-2 transition-colors ${
              activeTab === 'media' ? 'bg-brand-black text-white' : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            <Images className="w-4 h-4 text-brand-red" />
            <span>Media Library</span>
          </button>
        </div>

        {/* TAB 1: ANALYTICS OVERVIEW */}
        {activeTab === 'analytics' && (
          <div className="space-y-8 animate-fade-in">
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white p-6 border border-neutral-200 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Paid Revenue</span>
                  <span className="text-2xl font-black text-brand-black mt-1 block">{formatPrice(totalSalesRevenue)}</span>
                  <span className="text-[11px] text-neutral-500 font-medium mt-1">
                    Verified paid orders only
                  </span>
                </div>
                <div className="w-12 h-12 bg-neutral-100 text-brand-red flex items-center justify-center">
                  <DollarSign className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-6 border border-neutral-200 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Total Orders</span>
                  <span className="text-2xl font-black text-brand-black mt-1 block">{totalOrdersCount}</span>
                  <span className="text-[11px] text-neutral-500 font-medium mt-1">
                    {adminOrders.filter((o) => o.orderStatus === 'Delivered').length} delivered
                  </span>
                </div>
                <div className="w-12 h-12 bg-neutral-100 text-brand-black flex items-center justify-center">
                  <ShoppingBag className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-6 border border-neutral-200 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Average Order Value</span>
                  <span className="text-2xl font-black text-brand-red mt-1 block">{formatPrice(avgOrderValue)}</span>
                  <span className="text-[11px] text-neutral-500 font-medium mt-1">Across placed orders</span>
                </div>
                <div className="w-12 h-12 bg-neutral-100 text-brand-red flex items-center justify-center">
                  <TrendingUp className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-6 border border-neutral-200 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Ordering Customers</span>
                  <span className="text-2xl font-black text-brand-black mt-1 block">{totalCustomersCount}</span>
                  <span className="text-[11px] text-neutral-500 font-medium mt-1">Unique customer emails</span>
                </div>
                <div className="w-12 h-12 bg-neutral-100 text-brand-black flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
              </div>
            </div>

            {/* Live Catalog & Fulfillment Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 bg-white p-6 border border-neutral-200 shadow-sm">
                <div className="flex justify-between items-center mb-4 pb-2 border-b border-neutral-100">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                    Live Order Fulfillment Breakdown
                  </h3>
                  <span className="text-xs text-neutral-400 font-medium">Real Supabase orders</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {(['Pending Payment', 'Processing', 'Confirmed', 'Ready for Pickup', 'Shipped', 'Delivered', 'Cancelled', 'Returned'] as const).map((status) => (
                    <div key={status} className="p-3 border border-neutral-200 bg-neutral-50">
                      <span className="text-[10px] font-bold uppercase text-neutral-500 block">{status}</span>
                      <span className="text-xl font-black text-brand-black mt-1 block">
                        {adminOrders.filter((o) => o.orderStatus === status).length}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white p-6 border border-neutral-200 shadow-sm">
                <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black mb-4 pb-2 border-b border-neutral-100">
                  Live Catalog Categories ({categories.length})
                </h3>
                {categories.length === 0 ? (
                  <p className="text-xs text-neutral-400 py-8 text-center">No categories added yet.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {categories.slice(0, 5).map((cat) => {
                      const count = products.filter((p) => p.category === cat.slug).length;
                      const pct = products.length > 0 ? Math.round((count / products.length) * 100) : 0;
                      return (
                        <div key={cat.id}>
                          <div className="flex justify-between font-bold mb-1">
                            <span>{cat.name}</span>
                            <span className="text-brand-red">{count} items ({pct}%)</span>
                          </div>
                          <div className="w-full bg-neutral-100 h-2">
                            <div className="bg-brand-red h-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Orders Overview */}
            <div className="bg-white p-6 border border-neutral-200 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                  Recent Orders
                </h3>
                <button
                  onClick={() => setActiveTab('orders')}
                  className="text-xs text-brand-red font-bold uppercase hover:underline"
                >
                  View All Orders &rarr;
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-neutral-900 text-white uppercase text-[10px] tracking-wider">
                      <th className="p-3">Order Number</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Total Amount</th>
                      <th className="p-3">Payment</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {adminOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-neutral-400">
                          No orders placed yet.
                        </td>
                      </tr>
                    ) : (
                      adminOrders.slice(0, 5).map((o) => (
                        <tr key={o.id} className="hover:bg-neutral-50 font-medium">
                          <td className="p-3 font-mono font-bold text-brand-black">{o.orderNumber}</td>
                          <td className="p-3">
                            <span className="font-bold text-brand-black block">{o.customer.name}</span>
                            <span className="text-neutral-400 text-[10px]">{o.customer.email}</span>
                          </td>
                          <td className="p-3 font-bold text-brand-red">{formatPrice(o.total)}</td>
                          <td className="p-3 uppercase text-[10px]">
                            <span className="font-bold text-brand-black block">{getAutoPaymentBadge(o).badgeText}</span>
                            {getAutoPaymentBadge(o).sublabel && (
                              <span className="text-[9px] text-neutral-500">{getAutoPaymentBadge(o).sublabel}</span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 bg-neutral-100 text-brand-black font-bold uppercase text-[10px]">
                              {o.orderStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payment Gateway & Production Readiness Card */}
            {(gatewayStatus || prodReadiness) && (
              <div className="bg-white p-6 border border-neutral-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-brand-red" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                      Cashfree Payment Gateway &amp; Production Readiness
                    </h3>
                  </div>
                  {prodReadiness && (
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        prodReadiness.cashfree.environment === 'production' && prodReadiness.cashfree.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : prodReadiness.cashfree.mismatchReason
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {prodReadiness.cashfree.mismatchReason
                        ? 'Env / Key Mismatch'
                        : prodReadiness.cashfree.environment === 'production'
                        ? 'Production Mode Live'
                        : 'Sandbox Test Mode'}
                    </span>
                  )}
                </div>

                {gatewayStatus && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    {(['cashfree', ...(gatewayStatus.razorpay?.active ? (['razorpay'] as const) : [])] as const).map((gw) => {
                      const info = gatewayStatus[gw];
                      const isSandbox =
                        gw === 'cashfree' &&
                        gatewayStatus.cashfree.publicConfig?.environment !== 'production';
                      return (
                        <div key={gw} className="p-4 border border-neutral-200 bg-neutral-50 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black uppercase text-brand-black">
                              {gw} {isSandbox ? '(Test / Sandbox)' : '(Production)'}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                                info.active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {info.active ? (isSandbox ? 'Sandbox Ready' : 'Live Active') : 'Attention Needed'}
                            </span>
                          </div>
                          <p className="text-neutral-600">{info.message}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {prodReadiness && (
                  <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-brand-black">
                        Go-Live Switch Checklist (When Cashfree Approves KYC)
                      </span>
                      <span className="text-[11px] text-neutral-500">
                        Webhook URL: <code className="font-mono text-brand-black">{prodReadiness.webhookUrl}</code>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
                      <div className="p-2.5 bg-white border border-neutral-200">
                        <span className="font-bold uppercase block text-neutral-500 text-[10px]">Key Mode Match</span>
                        <span className={prodReadiness.cashfree.keyModeMatchesEnvironment ? 'text-green-700 font-bold' : 'text-red-600 font-bold'}>
                          {prodReadiness.cashfree.keyModeMatchesEnvironment
                            ? `Matched (${prodReadiness.cashfree.environment})`
                            : prodReadiness.cashfree.mismatchReason || 'Credentials missing'}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white border border-neutral-200">
                        <span className="font-bold uppercase block text-neutral-500 text-[10px]">Webhook Signature</span>
                        <span className={prodReadiness.cashfree.webhookVerificationReady ? 'text-green-700 font-bold' : 'text-amber-700 font-bold'}>
                          {prodReadiness.cashfree.hasDistinctWebhookSecret
                            ? 'Dedicated Webhook Secret Set'
                            : prodReadiness.cashfree.webhookVerificationReady
                            ? 'Verified via Secret Key'
                            : 'Secret Missing'}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white border border-neutral-200">
                        <span className="font-bold uppercase block text-neutral-500 text-[10px]">HTTPS Origin &amp; DB Role</span>
                        <span className={prodReadiness.httpsSiteUrl && prodReadiness.serviceRoleConfigured ? 'text-green-700 font-bold' : 'text-amber-700 font-bold'}>
                          {prodReadiness.httpsSiteUrl ? 'HTTPS Verified' : 'Set HTTPS SITE_URL'} ·{' '}
                          {prodReadiness.serviceRoleConfigured ? 'DB Key Active' : 'DB Key Missing'}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-neutral-600 leading-relaxed">
                      To enable live payments after Cashfree KYC approval: update{' '}
                      <code className="font-mono bg-white px-1 border">CASHFREE_APP_ID</code>,{' '}
                      <code className="font-mono bg-white px-1 border">CASHFREE_SECRET_KEY</code>,{' '}
                      <code className="font-mono bg-white px-1 border">CASHFREE_WEBHOOK_SECRET</code>, and set{' '}
                      <code className="font-mono bg-white px-1 border">CASHFREE_ENVIRONMENT=production</code> in Cloudflare Worker Secrets &amp;{' '}
                      <code className="font-mono bg-white px-1 border">.env.local</code>, then add{' '}
                      <code className="font-mono bg-white px-1 border">{prodReadiness.webhookUrl}</code> to Cashfree Production Webhooks.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 2F-Verify Rollout & Google SEO Sitemap Card */}
            {securityOverview && (
              <div className="bg-white p-6 border border-neutral-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-brand-red" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                      Account OTP Security (2F-Verify) &amp; Google SEO Sitemap
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      securityOverview.require2faAllUsers
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {securityOverview.require2faAllUsers
                      ? '2F-Verify Required (All Users)'
                      : '2F-Verify Suggested (Opt-In Mode)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black uppercase text-brand-black">
                        2F-Verify Rollout Policy
                      </span>
                      <span className="text-[11px] font-bold text-neutral-600">
                        {securityOverview.stats.usersWith2FA} / {securityOverview.stats.totalUsers} users active
                      </span>
                    </div>
                    <p className="text-neutral-600 text-[11px] leading-relaxed">
                      New signups and Email OTP logins verify via Resend (<code className="font-mono">{securityOverview.resendFromEmail}</code>). Currently users are suggested to turn on <strong>2F-Verify</strong> in their account before enforcing it globally.
                    </p>
                    <button
                      type="button"
                      disabled={isToggling2faPolicy}
                      onClick={() => handleToggleGlobal2fa(!securityOverview.require2faAllUsers)}
                      className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider border transition-colors disabled:opacity-50 ${
                        securityOverview.require2faAllUsers
                          ? 'border-amber-600 text-amber-800 bg-white hover:bg-amber-50'
                          : 'bg-brand-black text-white border-brand-black hover:bg-neutral-800'
                      }`}
                    >
                      {isToggling2faPolicy
                        ? 'Updating...'
                        : securityOverview.require2faAllUsers
                        ? 'Switch Back to Opt-In Suggestion Mode'
                        : 'Enforce 2F-Verify for All Users'}
                    </button>
                  </div>

                  <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-2.5">
                    <span className="font-black uppercase text-brand-black block">
                      Google Search Console &amp; Sitemap URL
                    </span>
                    <div className="p-2.5 bg-white border border-neutral-200 flex items-center justify-between gap-2">
                      <a
                        href={securityOverview.sitemapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[11px] font-bold text-brand-red hover:underline truncate"
                      >
                        {securityOverview.sitemapUrl}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(securityOverview.sitemapUrl);
                          showToast('Sitemap URL copied!', 'success');
                        }}
                        className="px-2 py-1 border border-neutral-300 text-[10px] font-bold uppercase hover:border-brand-black shrink-0"
                      >
                        Copy
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-600">
                      Robots URL: <code className="font-mono text-brand-black">{securityOverview.robotsUrl}</code>
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: WEBSITE THEME & HERO SLOGANS */}
        {activeTab === 'theme' && <AdminThemeHeroManager />}

        {/* TAB 2: PRODUCTS CRUD */}
        {activeTab === 'products' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white p-4 border border-neutral-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                {/* Search */}
                <div className="relative flex-1 sm:w-64">
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search by title, fabric..."
                    className="w-full border border-neutral-300 px-3 py-2 text-xs bg-neutral-50 focus:outline-none focus:border-brand-black"
                  />
                  {productSearch && (
                    <button onClick={() => setProductSearch('')} className="absolute right-2 top-2 text-neutral-400">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Category select */}
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="border border-neutral-300 px-3 py-2 text-xs uppercase font-bold bg-neutral-50"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleOpenNewProduct}
                className="btn-red py-2.5 px-4 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> Add New Garment
              </button>
            </div>

            {/* Products Table */}
            <div className="bg-white border border-neutral-200 overflow-x-auto shadow-sm">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-neutral-900 text-white uppercase text-[10px] tracking-wider">
                    <th className="p-3">Garment</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Price / Discount</th>
                    <th className="p-3">Stock Left</th>
                    <th className="p-3">Reviews</th>
                    <th className="p-3">Sizes</th>
                    <th className="p-3">Flags</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {filteredProductsList.map((p) => {
                    const stats = getProductRatingStats(p.id);
                    const pendingForProd = reviews.filter(
                      (r) => r.productId === p.id && r.status === 'pending'
                    ).length;
                    return (
                    <tr key={p.id} className="hover:bg-neutral-50 font-medium">
                      <td className="p-3 flex items-center gap-3">
                        <div className="relative w-12 h-16 bg-neutral-100 shrink-0 border border-neutral-200">
                          <Image src={p.images[0]} alt={p.name} fill className="object-cover" />
                        </div>
                        <div>
                          <span className="font-normal uppercase text-brand-black block truncate max-w-xs">{p.name}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">{p.fabric}</span>
                        </div>
                      </td>
                      <td className="p-3 uppercase text-[10px] text-neutral-600">{p.category}</td>
                      <td className="p-3">
                        <span className="font-bold text-brand-black block">{formatPrice(p.price)}</span>
                        {p.originalPrice && (
                          <span className="text-[10px] text-neutral-400 line-through">
                            {formatPrice(p.originalPrice)} (-{p.discountPercentage}%)
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`font-bold ${p.stock <= 15 ? 'text-brand-red' : 'text-green-700'}`}>
                          {p.stock} units
                        </span>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewProductFilter(p.id);
                            setReviewStatusFilter(pendingForProd > 0 ? 'pending' : 'all');
                            setActiveTab('reviews');
                          }}
                          className="text-left hover:underline"
                          title="Moderate reviews for this garment"
                        >
                          {stats.reviewCount > 0 ? (
                            <span className="inline-flex items-center gap-1 font-bold text-brand-black">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              {stats.rating.toFixed(1)} ({stats.reviewCount})
                            </span>
                          ) : (
                            <span className="text-[10px] text-neutral-400">No approved (0)</span>
                          )}
                          {pendingForProd > 0 && (
                            <span className="block text-[10px] font-bold text-amber-700 mt-0.5">
                              {pendingForProd} pending approval
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="p-3 text-[10px] text-neutral-600">
                        {p.sizes.join(', ')}
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1 flex-wrap">
                          {p.isNew && <span className="bg-black text-white text-[9px] px-1 font-bold">NEW</span>}
                          {p.isBestSeller && <span className="bg-brand-red text-white text-[9px] px-1 font-bold">HOT</span>}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleEditProduct(p)}
                            className="p-1.5 hover:text-brand-red transition-colors"
                            title="Edit Product"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Are you sure you want to delete ${p.name}?`)) {
                                deleteProduct(p.id);
                              }
                            }}
                            className="p-1.5 text-neutral-400 hover:text-brand-red transition-colors"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ORDERS & MANUAL COURIER BOOKING MANAGEMENT */}
        {activeTab === 'orders' && (
          <div className="bg-white border border-neutral-200 overflow-x-auto shadow-sm animate-fade-in">
            <div className="p-4 border-b border-neutral-200 flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                  Customer Orders & Manual Shipments ({adminOrders.length})
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Payment status is isolated from fulfillment status. Book courier parcels manually, then update consignment tracking via Manage Shipment.
                </p>
              </div>
              <button
                type="button"
                onClick={loadAdminOrders}
                className="btn-outline px-3 py-1.5 text-[11px] font-bold uppercase"
              >
                Refresh Orders
              </button>
            </div>

            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-neutral-900 text-white uppercase text-[10px] tracking-wider">
                  <th className="p-3">Order & Date</th>
                  <th className="p-3">Customer & Delivery Address</th>
                  <th className="p-3">Items & Quantities</th>
                  <th className="p-3">Courier & Shipping</th>
                  <th className="p-3">Payment Status</th>
                  <th className="p-3">Order Status</th>
                  <th className="p-3">Shipment / Tracking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {adminOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-neutral-400">
                      No orders found yet.
                    </td>
                  </tr>
                ) : (
                  adminOrders.map((o) => {
                    const shipStatus = o.shipment?.shipmentStatus || 'Not Booked';
                    return (
                      <tr key={o.id} className="hover:bg-neutral-50 font-medium align-top">
                        <td className="p-3">
                          <span className="font-mono font-bold text-brand-black block">{o.orderNumber}</span>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">
                            {new Date(o.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </td>
                        <td className="p-3 max-w-[220px]">
                          <span className="font-bold text-brand-black block">{o.customer.name}</span>
                          <span className="text-[10px] text-neutral-500 block">{o.customer.email}</span>
                          <span className="text-[10px] text-neutral-600 block">{o.customer.phone}</span>
                          <span
                            className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              o.callConfirmationRequested !== false
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-neutral-100 text-neutral-500'
                            }`}
                          >
                            <PhoneCall className="w-2.5 h-2.5" />
                            {o.callConfirmationRequested !== false
                              ? 'Call Confirmation Requested'
                              : 'No Pre-Dispatch Call'}
                          </span>
                          <span className="text-[10px] text-neutral-500 block mt-1">
                            {o.shippingAddress.street}, {o.shippingAddress.city}, {o.shippingAddress.state} —{' '}
                            <strong className="font-mono text-brand-black">
                              {o.shippingPincode || o.shippingAddress.pincode || '—'}
                            </strong>
                          </span>
                        </td>
                        <td className="p-3 max-w-[220px]">
                          <div className="space-y-1">
                            {o.items.map((item, i) => (
                              <div key={i} className="text-[11px] text-neutral-800">
                                <span className="font-bold">{item.quantity}x</span> {item.name}{' '}
                                <span className="text-neutral-400">({item.size})</span>
                              </div>
                            ))}
                          </div>
                          <div className="text-xs font-black text-brand-red mt-1.5">
                            Total: {formatPrice(o.total)}
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="font-bold text-brand-black block">
                            {o.deliveryMethodName || o.deliveryMethodCode || 'Standard'}
                          </span>
                          <span className="text-[11px] text-neutral-600 block">
                            Charged: {o.shippingFee === 0 ? 'FREE' : formatPrice(o.shippingFee)}
                          </span>
                          {o.deliverySnapshot?.courierCostBorneByStore && (
                            <span className="text-[10px] text-amber-700 font-semibold block">
                              Store pays courier fee (₹{o.deliverySnapshot.baseCharge})
                            </span>
                          )}
                          {o.pickupDistanceKm != null && (
                            <span className="text-[10px] text-green-700 block">
                              Distance: {o.pickupDistanceKm} KM
                            </span>
                          )}
                        </td>
                        <td className="p-3 uppercase text-[10px]">
                          {(() => {
                            const payBadge = getAutoPaymentBadge(o);
                            return (
                              <>
                                <span className="font-bold text-brand-black block">{payBadge.methodLabel}</span>
                                <span
                                  className={`inline-block mt-1 px-2 py-0.5 font-bold ${
                                    payBadge.tone === 'green'
                                      ? 'bg-green-100 text-green-800'
                                      : payBadge.tone === 'red'
                                      ? 'bg-red-100 text-red-700'
                                      : payBadge.tone === 'purple'
                                      ? 'bg-purple-100 text-purple-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {payBadge.statusLabel}
                                </span>
                                {payBadge.sublabel && (
                                  <span className="block mt-0.5 text-[9px] font-medium normal-case text-neutral-500">
                                    {payBadge.sublabel}
                                  </span>
                                )}
                                {(o.paymentStatus === 'paid' || o.paymentStatus === 'refunded') && (
                                  <span className="inline-flex items-center gap-1 mt-1 text-[9px] font-bold text-neutral-600 block">
                                    <Lock className="w-2.5 h-2.5 inline" /> Payment Locked
                                  </span>
                                )}
                                {o.refundStatus && (
                                  <span
                                    className={`block mt-1 text-[9px] font-bold px-1.5 py-0.5 ${
                                      payBadge.isRefundCompleted
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    Refund: {o.refundStatus}
                                  </span>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="p-3">
                          {(() => {
                            const isPaymentSettled =
                              o.paymentStatus === 'paid' || o.paymentStatus === 'refunded';
                            return (
                              <select
                                value={o.orderStatus}
                                onChange={async (e) => {
                                  const next = e.target.value as Order['orderStatus'];
                                  if (isPaymentSettled && next === 'Pending Payment') {
                                    showToast(
                                      'Payment is already settled; cannot revert status to Pending Payment.',
                                      'error'
                                    );
                                    return;
                                  }
                                  const ok = await updateOrderStatus(o.id, next);
                                  if (ok) {
                                    setAdminOrders((prev) =>
                                      prev.map((row) => (row.id === o.id ? { ...row, orderStatus: next } : row))
                                    );
                                  }
                                }}
                                className={`text-[11px] font-bold uppercase p-1.5 border ${
                                  o.orderStatus === 'Delivered'
                                    ? 'border-green-600 text-green-700 bg-green-50'
                                    : o.orderStatus === 'Shipped' || o.orderStatus === 'Out for Delivery'
                                    ? 'border-blue-600 text-blue-700 bg-blue-50'
                                    : o.orderStatus === 'Cancelled' || o.orderStatus === 'Returned'
                                    ? 'border-red-500 text-red-700 bg-red-50'
                                    : 'border-neutral-400 text-brand-black bg-white'
                                }`}
                              >
                                <option value="Pending Payment" disabled={isPaymentSettled}>
                                  {isPaymentSettled ? 'Pending Payment (Locked)' : 'Pending Payment'}
                                </option>
                                <option value="Confirmed">Confirmed</option>
                                <option value="Processing">Processing</option>
                                <option value="Ready for Pickup">Ready for Pickup</option>
                                <option value="Shipped">Shipped</option>
                                <option value="Out for Delivery">Out for Delivery</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Cancelled">Cancelled</option>
                                <option value="Returned">Returned</option>
                              </select>
                            );
                          })()}
                          {(o.orderStatus === 'Returned' || Boolean(o.returnStatus) || o.returnReason) && (
                            <div className="mt-2 p-2 bg-rose-50 border border-rose-200 text-[10px] text-rose-900 leading-snug max-w-[230px] space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <strong className="uppercase">Return Review</strong>
                                <span className="px-1.5 py-0.5 bg-white border border-rose-300 font-bold uppercase text-[9px]">
                                  {o.returnStatus || 'Requested'}
                                </span>
                              </div>
                              <span>{o.returnReason || 'Customer requested return'}</span>

                              {o.returnPhotos && o.returnPhotos.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {o.returnPhotos.map((photoUrl, pIdx) => (
                                    <button
                                      key={pIdx}
                                      type="button"
                                      onClick={() => setPreviewPhotoUrl(photoUrl)}
                                      className="relative w-9 h-9 border border-rose-300 bg-white overflow-hidden hover:opacity-80"
                                      title="View customer damage/condition photo"
                                    >
                                      <Image src={photoUrl} alt={`Return proof ${pIdx + 1}`} fill className="object-cover" />
                                    </button>
                                  ))}
                                </div>
                              )}

                              {o.returnDeliveryMode && (
                                <div className="p-1.5 bg-white border border-rose-200 text-neutral-800 space-y-0.5">
                                  <strong className="block uppercase text-[9px] text-rose-800">
                                    {o.returnDeliveryMode === 'courier'
                                      ? 'Return Courier Details'
                                      : 'Customer Store Drop-off'}
                                  </strong>
                                  {o.returnCourierName && (
                                    <span className="block">Service: {o.returnCourierName}</span>
                                  )}
                                  {o.returnTrackingNumber && (
                                    <span className="block font-mono font-bold">
                                      Tracking ID: {o.returnTrackingNumber}
                                    </span>
                                  )}
                                  {o.returnCourierNotes && (
                                    <span className="block text-neutral-500">
                                      {o.returnCourierNotes}
                                    </span>
                                  )}
                                </div>
                              )}

                              {(!o.returnStatus || o.returnStatus === 'Requested') && (
                                <div className="flex gap-1 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReturnReview(o, 'approve')}
                                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white py-1 px-1.5 text-[9px] font-bold uppercase"
                                  >
                                    Approve Return
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReturnReview(o, 'reject')}
                                    className="border border-rose-400 text-rose-800 hover:bg-rose-100 py-1 px-1.5 text-[9px] font-bold uppercase"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}

                              {['Approved', 'In Transit', 'Dropoff Scheduled'].includes(
                                o.returnStatus || ''
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenReturnReview(o, 'mark_received')}
                                  className="w-full bg-brand-black hover:bg-neutral-800 text-white py-1 px-2 text-[9px] font-bold uppercase"
                                >
                                  Mark Product Received at Store
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="p-3 space-y-1.5">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase ${
                              shipStatus === 'Delivered'
                                ? 'bg-green-100 text-green-800'
                                : shipStatus === 'Shipped' || shipStatus === 'In Transit' || shipStatus === 'Out for Delivery'
                                ? 'bg-blue-100 text-blue-800'
                                : shipStatus === 'Booked'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-neutral-100 text-neutral-700'
                            }`}
                          >
                            {shipStatus}
                          </span>
                          {(o.shipment?.trackingNumber || o.trackingNumber) && (
                            <span className="font-mono text-[10px] text-neutral-700 block">
                              AWB: {o.shipment?.trackingNumber || o.trackingNumber}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedShipmentOrder(o)}
                            className="btn-black px-2.5 py-1.5 text-[10px] font-bold uppercase block w-full text-center"
                          >
                            {shipStatus === 'Not Booked' ? 'Book / Mark Shipped' : 'Update Shipment'}
                          </button>
                          {(o.paymentStatus === 'paid' ||
                            (o.paymentStatus === 'refunded' &&
                              ['CANCELLED', 'FAILED'].includes(String(o.refundStatus || '').toUpperCase())) ||
                            ((o.orderStatus === 'Returned' || o.orderStatus === 'Cancelled') &&
                              o.paymentStatus === 'pending' &&
                              !['cashfree', 'razorpay'].includes(o.paymentMethod))) && (
                            <button
                              type="button"
                              onClick={() => handleOpenRefundModal(o)}
                              className="w-full border border-purple-700 text-purple-800 hover:bg-purple-700 hover:text-white px-2.5 py-1.5 text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              {o.paymentStatus === 'paid' || o.paymentStatus === 'refunded'
                                ? o.returnStatus &&
                                  ['Requested', 'Approved', 'In Transit', 'Dropoff Scheduled'].includes(
                                    o.returnStatus
                                  )
                                  ? 'Refund (Await Receipt)'
                                  : 'Issue Refund'
                                : 'Record GPay / Cash Refund'}
                            </button>
                          )}
                          {o.paymentStatus === 'refunded' && (
                            <div className="space-y-1">
                              <div className="text-[10px] font-bold text-purple-800 bg-purple-50 border border-purple-200 px-2 py-1 text-center">
                                {getAutoRefundChannelShortLabel(o)} · {o.refundStatus || 'Initiated'}
                                {o.refundAmount ? ` (₹${o.refundAmount.toLocaleString('en-IN')})` : ''}
                              </div>
                              {(o.refundMethod || o.refundReference) && (
                                <p className="text-[9px] font-bold uppercase text-neutral-700">
                                  Channel: {getAutoRefundChannelShortLabel(o)}
                                  {o.refundReference ? ` · Ref: ${o.refundReference}` : ''}
                                </p>
                              )}
                              {o.refundReason && (
                                <p className="text-[9px] text-neutral-600 leading-tight max-w-[190px]">
                                  {o.refundReason}
                                </p>
                              )}
                              {(o.paymentProvider === 'cashfree' || o.paymentMethod === 'cashfree') &&
                                !isManualRefundState(o) && (
                                <button
                                  type="button"
                                  disabled={syncingRefundOrderId === o.id}
                                  onClick={() => handleSyncRefundStatus(o)}
                                  className="w-full border border-neutral-300 text-neutral-700 hover:border-brand-black px-2 py-1 text-[9px] font-bold uppercase flex items-center justify-center gap-1 disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-2.5 h-2.5 ${syncingRefundOrderId === o.id ? 'animate-spin' : ''}`}
                                  />
                                  Sync Cashfree Refund
                                </button>
                              )}
                              {(o.refundStatus === 'ONHOLD' || o.refundStatus === 'PENDING') && (
                                <>
                                  <button
                                    type="button"
                                    disabled={stoppingCashfreeOrderId === o.id}
                                    onClick={() => handleStopCashfreeRefund(o)}
                                    className="w-full border border-red-400 text-red-700 hover:bg-red-50 px-2 py-1 text-[9px] font-bold uppercase text-center disabled:opacity-50"
                                  >
                                    {stoppingCashfreeOrderId === o.id
                                      ? 'Stopping...'
                                      : 'Stop Cashfree Refund'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenRefundModal(o, 'manual_gpay')}
                                    className="w-full border border-amber-500 text-amber-800 hover:bg-amber-50 px-2 py-1 text-[9px] font-bold uppercase text-center"
                                  >
                                    Pay Manual (GPay / Cash)
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB: SHIPPING, COURIERS & PIN CODES */}
        {activeTab === 'shipping' && <AdminShippingManager />}

        {/* TAB: STORE PICKUP & BUSINESS DETAILS */}
        {activeTab === 'pickup' && <AdminStorePickupManager />}

        {/* TAB 4: CATEGORIES MANAGEMENT */}
        {activeTab === 'categories' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-white p-4 border border-neutral-200">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                  Department Categories ({categories.length})
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {categories.filter((c) => c.isActive !== false).length} active on storefront ·{' '}
                  {categories.filter((c) => c.isActive === false).length} disabled
                </p>
              </div>
              <button
                onClick={handleOpenNewCategory}
                className="btn-red py-2 px-4 text-xs font-bold uppercase flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" /> Add Category
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat) => {
                const isActive = cat.isActive !== false;
                const productCount = products.filter((p) => p.category === cat.slug).length;
                return (
                  <div
                    key={cat.id}
                    className={`border overflow-hidden shadow-sm flex flex-col justify-between transition-colors ${
                      isActive ? 'bg-white border-neutral-200' : 'bg-neutral-50 border-neutral-300 opacity-85'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[16/9] w-full bg-neutral-100 group">
                        {cat.image ? (
                          <Image
                            src={cat.image}
                            alt={cat.name}
                            fill
                            className={`object-cover transition-all ${!isActive ? 'grayscale opacity-60' : ''}`}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-400 text-xs">
                            No Preview Image
                          </div>
                        )}
                        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 shadow-sm ${
                              isActive ? 'bg-emerald-600 text-white' : 'bg-neutral-900 text-neutral-200'
                            }`}
                          >
                            {isActive ? 'Active' : 'Disabled'}
                          </span>
                          {cat.featured && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-brand-red text-white shadow-sm">
                              Featured
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEditCategory(cat)}
                          className="absolute bottom-2.5 right-2.5 bg-black/75 hover:bg-black text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <ImagePlus className="w-3.5 h-3.5" /> Change Photo
                        </button>
                      </div>
                      <div className="p-4">
                        <div className="flex justify-between items-start gap-2">
                          <h4 className="font-bold uppercase text-brand-black text-sm">{cat.name}</h4>
                          <span className="text-[10px] font-mono text-neutral-400 shrink-0">/{cat.slug}</span>
                        </div>
                        <p className="text-xs text-neutral-600 mt-2 line-clamp-2">{cat.description}</p>
                        <p className="text-[11px] font-bold text-neutral-500 mt-3">
                          {productCount} {productCount === 1 ? 'product' : 'products'} linked
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-neutral-100 bg-neutral-50/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditCategory(cat)}
                          className="px-2.5 py-1.5 border border-neutral-300 bg-white hover:border-black text-neutral-800 text-[11px] font-bold uppercase flex items-center gap-1"
                          title="Edit category details and preview picture"
                        >
                          <Edit2 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCategory(cat.id, { isActive: !isActive })}
                          className={`px-2.5 py-1.5 border text-[11px] font-bold uppercase flex items-center gap-1 ${
                            isActive
                              ? 'border-neutral-300 bg-white hover:border-amber-600 hover:text-amber-700 text-neutral-700'
                              : 'border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                          title={isActive ? 'Hide this category from storefront' : 'Show this category on storefront'}
                        >
                          {isActive ? (
                            <>
                              <EyeOff className="w-3 h-3" /> Disable
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" /> Enable
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCategory(cat.id, { featured: !cat.featured })}
                          className={`px-2 py-1.5 border text-[11px] font-bold uppercase flex items-center gap-1 ${
                            cat.featured
                              ? 'border-brand-red/30 bg-red-50 text-brand-red hover:bg-red-100'
                              : 'border-neutral-300 bg-white text-neutral-500 hover:text-black'
                          }`}
                          title={cat.featured ? 'Remove from Homepage Featured Categories' : 'Show on Homepage Featured Categories'}
                        >
                          <Star className={`w-3 h-3 ${cat.featured ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete category ${cat.name}?`)) {
                            deleteCategory(cat.id);
                          }
                        }}
                        className="p-1.5 text-neutral-400 hover:text-brand-red transition-colors"
                        title="Delete category permanently"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 6: HERO BANNERS MANAGEMENT */}
        {activeTab === 'banners' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white p-4 border border-neutral-200 flex justify-between items-center">
              <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                Homepage Hero Banners ({banners.length})
              </h3>
              <button
                onClick={() => setIsBannerModalOpen(true)}
                className="btn-red py-2 px-4 text-xs font-bold uppercase flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Banner
              </button>
            </div>

            {banners.length === 0 ? (
              <div className="bg-white border border-neutral-200 p-10 text-center text-neutral-400 text-xs">
                <ImageIcon className="w-10 h-10 mx-auto mb-3 text-neutral-300" />
                <p>No hero banners yet. Add one to fill the homepage hero section.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {banners.map((banner) => (
                  <div key={banner.id} className={`bg-white border shadow-sm grid grid-cols-1 md:grid-cols-12 gap-6 items-center p-6 ${
                    banner.isActive ? 'border-neutral-200' : 'border-neutral-300 opacity-60'
                  }`}>
                    <div className="md:col-span-5 relative aspect-[16/9] bg-neutral-100 overflow-hidden border">
                      <Image src={banner.image} alt={banner.title} fill className="object-cover" />
                    </div>
                    <div className="md:col-span-7 space-y-2 text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-brand-red block">
                        {banner.badge || 'NO BADGE'}
                      </span>
                      <h4 className="text-lg font-black uppercase text-brand-black font-display">{banner.title}</h4>
                      <p className="text-neutral-600 leading-relaxed">{banner.subtitle}</p>
                      <div className="pt-2 text-neutral-500">
                        CTA Link: <strong className="text-brand-black font-mono">{banner.ctaLink}</strong> ({banner.ctaText})
                      </div>
                      <div className="pt-3 flex items-center gap-4 border-t border-neutral-100">
                        <button
                          onClick={() => updateBanner(banner.id, { isActive: !banner.isActive })}
                          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 border ${
                            banner.isActive
                              ? 'border-green-600 text-green-700 bg-green-50'
                              : 'border-neutral-400 text-neutral-500 bg-neutral-100'
                          }`}
                        >
                          {banner.isActive ? 'Active — Hide' : 'Hidden — Show'}
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete banner "${banner.title}"?`)) {
                              deleteBanner(banner.id);
                            }
                          }}
                          className="text-[10px] font-bold uppercase tracking-wider text-brand-red hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 7: PER-PRODUCT REVIEWS MODERATION */}
        {activeTab === 'reviews' && (() => {
          const productScopedReviews =
            reviewProductFilter === 'all'
              ? reviews
              : reviews.filter((r) => r.productId === reviewProductFilter);

          const pendingCount = productScopedReviews.filter((r) => r.status === 'pending').length;
          const approvedCount = productScopedReviews.filter((r) => r.status === 'approved').length;
          const rejectedCount = productScopedReviews.filter((r) => r.status === 'rejected').length;

          const statusOrder: Record<ReviewStatus, number> = {
            pending: 0,
            approved: 1,
            rejected: 2,
          };

          const filteredReviews = productScopedReviews
            .filter((r) => reviewStatusFilter === 'all' || r.status === reviewStatusFilter)
            .slice()
            .sort((a, b) => {
              if (reviewStatusFilter === 'all' && a.status !== b.status) {
                return statusOrder[a.status] - statusOrder[b.status];
              }
              return b.createdAt.localeCompare(a.createdAt);
            });

          return (
            <div className="space-y-6 animate-fade-in">
              <div className="bg-white p-4 border border-neutral-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                  <h2 className="text-sm font-black uppercase tracking-tight text-brand-black">
                    Customer Reviews Moderation ({filteredReviews.length})
                  </h2>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Only admin-approved reviews are published to the storefront and counted toward product ratings.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                  <select
                    value={reviewProductFilter}
                    onChange={(e) => setReviewProductFilter(e.target.value)}
                    className="border border-neutral-300 px-3 py-2 text-xs font-bold bg-neutral-50 flex-1 sm:flex-initial max-w-xs"
                  >
                    <option value="all">All Products ({reviews.length})</option>
                    {products.map((p) => {
                      const stats = getProductRatingStats(p.id);
                      const totalForProd = reviews.filter((r) => r.productId === p.id).length;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({stats.reviewCount} live / {totalForProd} total)
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    onClick={async () => {
                      setIsRefreshingReviews(true);
                      await refreshAdminReviews();
                      setIsRefreshingReviews(false);
                    }}
                    disabled={isRefreshingReviews}
                    className="btn-outline py-2 px-3 text-xs font-bold uppercase flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingReviews ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* Approval Status Filter Tabs */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all' as const, label: `All (${productScopedReviews.length})` },
                  { id: 'pending' as const, label: `Pending Approval (${pendingCount})` },
                  { id: 'approved' as const, label: `Approved (${approvedCount})` },
                  { id: 'rejected' as const, label: `Rejected (${rejectedCount})` },
                ].map((tab) => {
                  const active = reviewStatusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReviewStatusFilter(tab.id)}
                      className={`px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider border transition-colors ${
                        active
                          ? 'bg-brand-black text-white border-brand-black'
                          : tab.id === 'pending' && pendingCount > 0
                            ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {filteredReviews.length === 0 ? (
                <div className="bg-white border border-neutral-200 p-12 text-center text-xs text-neutral-500">
                  No reviews found for this filter yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredReviews.map((rev) => {
                    const prod = products.find((p) => p.id === rev.productId);
                    const isBusy = moderatingReviewId === rev.id;
                    return (
                      <div
                        key={rev.id}
                        className={`border p-4 sm:p-5 flex flex-col lg:flex-row justify-between gap-4 shadow-sm ${
                          rev.status === 'pending'
                            ? 'bg-amber-50/30 border-amber-300'
                            : rev.status === 'rejected'
                              ? 'bg-neutral-50 border-neutral-200 opacity-85'
                              : 'bg-white border-neutral-200'
                        }`}
                      >
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 ${
                                rev.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : rev.status === 'rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-200/80 text-amber-950'
                              }`}
                            >
                              {rev.status === 'approved' ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Approved
                                </>
                              ) : rev.status === 'rejected' ? (
                                <>
                                  <X className="w-3 h-3" /> Rejected
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3 h-3" /> Pending Approval
                                </>
                              )}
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
                            {rev.verifiedPurchase && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-green-100 text-green-800">
                                Verified Buyer
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-neutral-700 leading-relaxed">{rev.comment}</p>

                          <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-2 pt-1">
                            <span className="font-semibold text-neutral-800">{rev.userName}</span>
                            <span>•</span>
                            <span>Submitted {rev.createdAt}</span>
                            {rev.reviewedAt && (
                              <>
                                <span>•</span>
                                <span>Moderated {rev.reviewedAt}</span>
                              </>
                            )}
                            {prod && (
                              <>
                                <span>•</span>
                                <Link
                                  href={`/shop/${prod.slug}#reviews`}
                                  className="text-brand-red font-semibold hover:underline"
                                >
                                  {prod.name}
                                </Link>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-wrap lg:flex-col items-center lg:items-end justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {rev.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleModerateReview(rev.id, 'approved')}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold uppercase flex items-center gap-1 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                Approve
                              </button>
                            )}

                            {rev.status !== 'rejected' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleModerateReview(rev.id, 'rejected')}
                                className="px-3 py-1.5 border border-red-300 bg-white hover:bg-red-50 text-brand-red text-[11px] font-bold uppercase flex items-center gap-1 disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            )}

                            {rev.status === 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleModerateReview(rev.id, 'pending')}
                                className="px-2.5 py-1.5 border border-neutral-300 bg-white hover:border-black text-neutral-700 text-[11px] font-bold uppercase flex items-center gap-1 disabled:opacity-50"
                                title="Move back to Pending Approval"
                              >
                                <Clock className="w-3.5 h-3.5" /> Unpublish
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (confirm('Delete this customer review permanently?')) {
                                deleteReview(rev.id);
                              }
                            }}
                            className="text-[11px] font-bold uppercase text-neutral-400 hover:text-brand-red flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 8: MEDIA LIBRARY (Supabase Storage) */}
        {activeTab === 'media' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white p-4 border border-neutral-200 flex justify-between items-center">
              <h3 className="text-sm font-bold uppercase tracking-wider text-brand-black">
                Product Images &amp; Media ({mediaFiles.length})
              </h3>
              <div className="flex items-center gap-3">
                <select
                  value={mediaFilter}
                  onChange={(e) => setMediaFilter(e.target.value as 'all' | 'inuse' | 'unused')}
                  className="border p-2 bg-neutral-50 text-xs font-bold uppercase"
                >
                  <option value="all">All files</option>
                  <option value="inuse">In use</option>
                  <option value="unused">Not in use</option>
                </select>
                <button
                  onClick={handleDeleteUnusedMedia}
                  disabled={isDeletingUnused || mediaFiles.every((f) => isMediaInUse(f.path))}
                  className="btn-outline py-2 px-4 text-xs font-bold uppercase text-brand-red border-brand-red/40 hover:bg-brand-red hover:text-white disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5"
                >
                  {isDeletingUnused ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  Delete Unused ({mediaFiles.filter((f) => !isMediaInUse(f.path)).length})
                </button>
                <button
                  onClick={loadMediaFiles}
                  className="btn-outline py-2 px-4 text-xs font-bold uppercase flex items-center gap-1.5"
                >
                  <Loader2 className={`w-4 h-4 ${mediaLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
                <label
                  className={`btn-red py-2 px-4 text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer ${
                    isMediaUploading ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {isMediaUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                  {isMediaUploading ? 'Uploading...' : 'Upload Files'}
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                    className="hidden"
                    onChange={handleMediaUpload}
                    disabled={isMediaUploading}
                  />
                </label>
              </div>
            </div>

            {mediaLoading ? (
              <div className="bg-white border border-neutral-200 p-10 text-center text-neutral-400 text-xs">
                <Loader2 className="w-6 h-6 mx-auto mb-3 animate-spin text-brand-red" />
                Loading media library...
              </div>
            ) : mediaFiles.length === 0 ? (
              <div className="bg-white border border-neutral-200 p-10 text-center text-neutral-400 text-xs">
                <Images className="w-10 h-10 mx-auto mb-3 text-neutral-300" />
                <p>No files in the product-images bucket yet. Upload files or add product photos.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {mediaFiles
                  .filter((f) =>
                    mediaFilter === 'all'
                      ? true
                      : mediaFilter === 'inuse'
                      ? isMediaInUse(f.path)
                      : !isMediaInUse(f.path)
                  )
                  .map((file) => {
                  const inUse = isMediaInUse(file.path);
                  return (
                  <div key={file.path} className="bg-white border border-neutral-200 overflow-hidden group">
                    <div className="relative aspect-square bg-neutral-100">
                      <Image src={file.url} alt={file.name} fill className="object-cover" unoptimized />
                      <span
                        className={`absolute top-2 left-2 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 ${
                          inUse ? 'bg-green-600 text-white' : 'bg-neutral-700/80 text-neutral-200'
                        }`}
                      >
                        {inUse ? 'In use' : 'Unused'}
                      </span>
                      <button
                        onClick={() => handleDeleteMediaFile(file.path)}
                        className="absolute top-2 right-2 w-7 h-7 bg-black/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-brand-red"
                        title="Delete file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-2.5">
                      <p className="text-[11px] font-bold text-brand-black truncate" title={file.path}>{file.name}</p>
                      <p className="text-[10px] text-neutral-400 mt-0.5">
                        {file.folder} • {(file.size / 1024).toFixed(0)} KB
                      </p>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(file.url);
                          showToast('Image URL copied', 'success');
                        }}
                        className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-red hover:underline"
                      >
                        Copy URL
                      </button>
                    </div>
                  </div>
                  );
                  })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* BANNER ADD MODAL */}
      {isBannerModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsBannerModalOpen(false)} />
          <div className="relative bg-white w-full max-w-xl p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <h3 className="text-base font-black uppercase text-brand-black">Add Hero Banner</h3>
              <button onClick={() => setIsBannerModalOpen(false)}>
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSaveBanner} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Banner Headline *</label>
                <input
                  type="text"
                  required
                  value={banTitle}
                  onChange={(e) => setBanTitle(e.target.value)}
                  placeholder="E.g. New Season Edit 2026"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Subtitle</label>
                <input
                  type="text"
                  value={banSubtitle}
                  onChange={(e) => setBanSubtitle(e.target.value)}
                  placeholder="Short supporting line shown under the headline"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Badge Text</label>
                  <input
                    type="text"
                    value={banBadge}
                    onChange={(e) => setBanBadge(e.target.value)}
                    placeholder="E.g. NEW SEASON"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">CTA Button Text</label>
                  <input
                    type="text"
                    value={banCtaText}
                    onChange={(e) => setBanCtaText(e.target.value)}
                    placeholder="Shop Now"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">CTA Link</label>
                <input
                  type="text"
                  value={banCtaLink}
                  onChange={(e) => setBanCtaLink(e.target.value)}
                  placeholder="/shop"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold uppercase text-brand-black">Banner Image *</label>
                  <label
                    className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 border border-brand-black cursor-pointer transition-colors ${
                      isUploadingBannerImage ? 'opacity-50 pointer-events-none' : 'hover:bg-brand-black hover:text-white'
                    }`}
                  >
                    {isUploadingBannerImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    {isUploadingBannerImage ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      className="hidden"
                      onChange={handleBannerImageUpload}
                      disabled={isUploadingBannerImage}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={banImage}
                  onChange={(e) => setBanImage(e.target.value)}
                  placeholder="https://images.unsplash.com/... or upload an image"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black font-mono text-[11px]"
                />
                {banImage && (
                  <div className="relative w-full h-32 mt-2 border border-neutral-200 bg-neutral-100">
                    <Image src={banImage} alt="Banner preview" fill className="object-cover" />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={banIsActive}
                  onChange={(e) => setBanIsActive(e.target.checked)}
                  className="accent-brand-red"
                />
                <span>Active (visible on homepage)</span>
              </label>

              <div className="pt-4 border-t border-neutral-200 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsBannerModalOpen(false)}
                  className="flex-1 btn-outline py-3 text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 btn-red py-3 text-center font-bold uppercase"
                >
                  Save Banner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCT ADD/EDIT MODAL */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsProductModalOpen(false)} />
          <div className="relative bg-white w-full max-w-2xl p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <h3 className="text-base font-black uppercase text-brand-black">
                {editingProductId ? 'Edit Garment Details' : 'Add New Clothing Item'}
              </h3>
              <button onClick={() => setIsProductModalOpen(false)}>
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Product Title *</label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="E.g. Monogram Tailored Blazer"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Department Category *</label>
                  <div className="flex gap-2">
                    <select
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="flex-1 border p-2.5 bg-neutral-50 focus:border-brand-black uppercase font-bold"
                    >
                      {categories.length === 0 && <option value="">No categories — add one</option>}
                      {categories.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}{c.isActive === false ? ' (Disabled)' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleOpenNewCategory}
                      className="btn-outline px-3 text-[10px] font-bold uppercase whitespace-nowrap"
                      title="Create a new category"
                    >
                      <Plus className="w-3.5 h-3.5 inline mr-1" /> New
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Textile Fabric / Composition *</label>
                <input
                  type="text"
                  required
                  value={prodFabric}
                  onChange={(e) => setProdFabric(e.target.value)}
                  placeholder="100% Long-Staple Supima Cotton (240 GSM)"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="1499"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Original MRP (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={prodOriginalPrice}
                    onChange={(e) => setProdOriginalPrice(e.target.value)}
                    placeholder="Optional"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Stock Units *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    placeholder="25"
                    className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
              </div>
              {computedDiscountPreview > 0 && (
                <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5">
                  Auto-calculated Storefront Savings Badge: {computedDiscountPreview}% OFF (MRP ₹{parsedOriginalPricePreview.toLocaleString('en-IN')} &rarr; Selling ₹{parsedPricePreview.toLocaleString('en-IN')})
                </p>
              )}

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Available Sizes (Comma separated)</label>
                <input
                  type="text"
                  value={prodSizes}
                  onChange={(e) => setProdSizes(e.target.value)}
                  placeholder="S, M, L, XL, XXL"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold uppercase text-brand-black">Product Photos</label>
                  <label
                    className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 border border-brand-black cursor-pointer transition-colors ${
                      isUploadingImages ? 'opacity-50 pointer-events-none' : 'hover:bg-brand-black hover:text-white'
                    }`}
                  >
                    {isUploadingImages ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    {isUploadingImages ? 'Uploading...' : 'Upload Photos'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      multiple
                      className="hidden"
                      onChange={handleProductImageUpload}
                      disabled={isUploadingImages}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={prodImages}
                  onChange={(e) => setProdImages(e.target.value)}
                  placeholder="https://images.unsplash.com/... or upload photos above"
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black font-mono text-[11px]"
                />
                {prodImages.split(',').map((s) => s.trim()).filter(Boolean).length > 0 && (
                  <div className="flex gap-2 mt-2 overflow-x-auto">
                    {prodImages.split(',').map((s) => s.trim()).filter(Boolean).map((url, idx) => (
                      <div key={idx} className="relative w-14 h-14 shrink-0 border border-neutral-200 bg-neutral-100">
                        <Image src={url} alt={`Product photo ${idx + 1}`} fill className="object-cover" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Product Description</label>
                <textarea
                  rows={3}
                  value={prodDescription}
                  onChange={(e) => setProdDescription(e.target.value)}
                  placeholder="Describe the silhouette, hand-feel, collar, and tailoring..."
                  className="w-full border p-2.5 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div className="flex gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={prodIsNew}
                    onChange={(e) => setProdIsNew(e.target.checked)}
                    className="accent-brand-red"
                  />
                  <span>Mark as New Arrival</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={prodIsBestSeller}
                    onChange={(e) => setProdIsBestSeller(e.target.checked)}
                    className="accent-brand-red"
                  />
                  <span>Mark as Best Seller</span>
                </label>
              </div>

              <div className="pt-4 border-t border-neutral-200 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="flex-1 btn-outline py-3 text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="flex-1 btn-red py-3 text-center font-bold uppercase disabled:opacity-50"
                >
                  {isSavingProduct ? 'Saving...' : editingProductId ? 'Update Garment & Price' : 'Create Garment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY ADD / EDIT MODAL */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={handleCloseCategoryModal} />
          <div className="relative bg-white w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <h3 className="text-base font-black uppercase text-brand-black">
                {editingCategoryId ? 'Edit Category' : 'Add New Category'}
              </h3>
              <button type="button" onClick={handleCloseCategoryModal}>
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="mt-4 space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold uppercase text-brand-black">Preview Picture *</label>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 border border-neutral-300 bg-neutral-50 hover:border-black hover:bg-white font-bold uppercase text-[10px]">
                    {isUploadingCategoryImage ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading...
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-3.5 h-3.5" /> Upload Picture
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCategoryImageUpload}
                      disabled={isUploadingCategoryImage}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="relative aspect-[16/9] w-full bg-neutral-100 border border-neutral-200 overflow-hidden mb-2 flex items-center justify-center">
                  {newCatImage.trim() && !catPreviewError ? (
                    <>
                      <img
                        src={newCatImage.trim()}
                        alt={newCatName || 'Category preview'}
                        onError={() => setCatPreviewError(true)}
                        onLoad={() => setCatPreviewError(false)}
                        className={`w-full h-full object-cover transition-all ${!newCatIsActive ? 'grayscale opacity-60' : ''}`}
                      />
                      {!newCatIsActive && (
                        <span className="absolute top-2 left-2 bg-neutral-900/90 text-white text-[10px] font-bold uppercase px-2 py-0.5">
                          Disabled
                        </span>
                      )}
                    </>
                  ) : (
                    <div className="text-center px-4 text-neutral-400">
                      <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-50" />
                      <span className="text-[11px] block">
                        {catPreviewError
                          ? 'Preview failed to load — check URL or upload another image'
                          : 'Upload a preview picture or paste an image URL below'}
                      </span>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={newCatImage}
                  onChange={(e) => {
                    setNewCatImage(e.target.value);
                    setCatPreviewError(false);
                  }}
                  placeholder="https://images.unsplash.com/... or upload above"
                  className="w-full border p-2.5 bg-neutral-50 font-mono text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Category Name *</label>
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="E.g. Traditional Wear"
                    className="w-full border p-2.5 bg-neutral-50"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">URL Slug</label>
                  <input
                    type="text"
                    value={newCatSlug}
                    onChange={(e) => setNewCatSlug(e.target.value)}
                    placeholder="auto-generated-from-name"
                    className="w-full border p-2.5 bg-neutral-50 font-mono text-[11px]"
                  />
                  {editingCategoryId && (
                    <p className="text-[10px] text-neutral-500 mt-1">
                      Keep unchanged so linked products stay matched.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Brief summary of this department..."
                  className="w-full border p-2.5 bg-neutral-50"
                />
              </div>

              <div className="space-y-2.5 pt-1 border-t border-neutral-100">
                <label className="flex items-start gap-2.5 cursor-pointer pt-2">
                  <input
                    type="checkbox"
                    checked={newCatIsActive}
                    onChange={(e) => setNewCatIsActive(e.target.checked)}
                    className="mt-0.5 accent-brand-black"
                  />
                  <span>
                    <span className="font-bold uppercase text-brand-black block">
                      Active (Visible on Storefront)
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      Uncheck to disable and hide this category from homepage, menu, and shop filters.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCatFeatured}
                    onChange={(e) => setNewCatFeatured(e.target.checked)}
                    className="mt-0.5 accent-brand-red"
                  />
                  <span>
                    <span className="font-bold uppercase text-brand-black block">
                      Featured on Homepage
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      Include in the homepage Featured Categories showcase (up to 6 active categories).
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-4 flex gap-2">
                <button
                  type="button"
                  onClick={handleCloseCategoryModal}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingCategoryImage}
                  className="flex-1 btn-red py-2.5 text-xs text-center font-bold uppercase disabled:opacity-50"
                >
                  {editingCategoryId ? 'Update Category' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ISSUE GATEWAY REFUND MODAL */}
      {refundModalOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !isSubmittingRefund && setRefundModalOrder(null)} />
          <div className="relative bg-white w-full max-w-md p-6 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h3 className="text-base font-black uppercase text-brand-black">
                  Issue Customer Refund
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Order #{refundModalOrder.orderNumber} · {refundModalOrder.customer.name}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingRefund}
                onClick={() => setRefundModalOrder(null)}
              >
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSubmitRefund} className="mt-4 space-y-3 text-xs">
              <div className="p-3 bg-neutral-50 border border-neutral-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Paid via:</span>
                  <strong className="uppercase text-brand-black">
                    {refundModalOrder.paymentProvider || refundModalOrder.paymentMethod}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Order Total:</span>
                  <strong className="text-brand-black">{formatPrice(refundModalOrder.total)}</strong>
                </div>
                {refundModalOrder.returnReason && (
                  <p className="text-[11px] text-rose-700 pt-1 border-t border-neutral-200 mt-1">
                    <strong>Return Reason:</strong> {refundModalOrder.returnReason}
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  Refund Payout Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(refundModalOrder.paymentProvider === 'cashfree' ||
                    refundModalOrder.paymentProvider === 'razorpay' ||
                    refundModalOrder.paymentMethod === 'cashfree' ||
                    refundModalOrder.paymentMethod === 'razorpay') &&
                    refundModalOrder.paymentStatus !== 'refunded' && (
                      <button
                        type="button"
                        onClick={() => setRefundModeInput('gateway')}
                        className={`p-2 border font-bold uppercase text-[10px] ${
                          refundModeInput === 'gateway'
                            ? 'border-purple-700 bg-purple-50 text-purple-900'
                            : 'border-neutral-300 text-neutral-600'
                        }`}
                      >
                        Cashfree PG Refund
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setRefundModeInput('manual_gpay')}
                    className={`p-2 border font-bold uppercase text-[10px] ${
                      refundModeInput === 'manual_gpay'
                        ? 'border-purple-700 bg-purple-50 text-purple-900'
                        : 'border-neutral-300 text-neutral-600'
                    }`}
                  >
                    Manual GPay / UPI
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundModeInput('manual_cash')}
                    className={`p-2 border font-bold uppercase text-[10px] ${
                      refundModeInput === 'manual_cash'
                        ? 'border-purple-700 bg-purple-50 text-purple-900'
                        : 'border-neutral-300 text-neutral-600'
                    }`}
                  >
                    Manual Store Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundModeInput('manual_bank')}
                    className={`p-2 border font-bold uppercase text-[10px] ${
                      refundModeInput === 'manual_bank'
                        ? 'border-purple-700 bg-purple-50 text-purple-900'
                        : 'border-neutral-300 text-neutral-600'
                    }`}
                  >
                    Bank Transfer / NEFT
                  </button>
                </div>
                {refundModeInput === 'gateway' ? (
                  <p className="text-[10px] text-neutral-500 mt-1">
                    Calls Cashfree Refund API directly. Note: if Cashfree balance is ₹0, it shows <strong>ONHOLD</strong>; you can then stop it &amp; switch to Manual GPay/Cash anytime.
                  </p>
                ) : (
                  <p className="text-[10px] text-neutral-600 mt-1">
                    Syncs with Cashfree first to block double refunds and automatically attempts to cancel any held/pending Cashfree refund before recording this payout.
                  </p>
                )}
              </div>

              {refundModalOrder.returnStatus &&
                ['Requested', 'Approved', 'In Transit', 'Dropoff Scheduled'].includes(
                  refundModalOrder.returnStatus
                ) && (
                  <div className="p-2.5 bg-amber-50 border border-amber-300 text-[11px] text-amber-900 space-y-1.5">
                    <strong className="block uppercase">
                      Return Not Marked Received Yet ({refundModalOrder.returnStatus})
                    </strong>
                    <span>
                      Standard policy requires marking the returned product Received at Store first.
                    </span>
                    <label className="flex items-center gap-2 font-bold cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={confirmWithoutReceipt}
                        onChange={(e) => setConfirmWithoutReceipt(e.target.checked)}
                        className="accent-brand-red"
                      />
                      <span>Override &amp; approve refund anyway</span>
                    </label>
                  </div>
                )}

              {refundModeInput !== 'gateway' && (
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">
                    {refundModeInput === 'manual_cash'
                      ? 'Cash Receipt / Voucher Note'
                      : 'GPay UPI Transaction ID / Bank UTR'}
                  </label>
                  <input
                    type="text"
                    value={refundReferenceInput}
                    onChange={(e) => setRefundReferenceInput(e.target.value)}
                    placeholder={
                      refundModeInput === 'manual_cash'
                        ? 'E.g. Store cash counter receipt #104'
                        : 'E.g. 434012345678 / UPI Ref'
                    }
                    className="w-full border p-2.5 bg-neutral-50 font-mono text-[11px]"
                  />
                </div>
              )}

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  Refund Amount (₹) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={refundModalOrder.total}
                  step="1"
                  required
                  value={refundAmountInput}
                  onChange={(e) => setRefundAmountInput(e.target.value)}
                  className="w-full border p-2.5 bg-neutral-50 font-bold"
                />
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  Refund Reason / Internal Note *
                </label>
                <textarea
                  rows={3}
                  required
                  value={refundReasonInput}
                  onChange={(e) => setRefundReasonInput(e.target.value)}
                  placeholder="Returned garment checked and approved"
                  className="w-full border p-2.5 bg-neutral-50"
                />
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  disabled={isSubmittingRefund}
                  onClick={() => setRefundModalOrder(null)}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRefund}
                  className="flex-1 bg-purple-700 hover:bg-purple-800 text-white py-2.5 text-xs text-center font-bold uppercase disabled:opacity-50"
                >
                  {isSubmittingRefund
                    ? 'Processing...'
                    : refundModeInput === 'gateway'
                    ? 'Confirm Gateway Refund'
                    : 'Confirm Manual Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RETURN APPROVAL / REJECTION / RECEIVED MODAL */}
      {returnReviewOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => !isSubmittingReturnReview && setReturnReviewOrder(null)}
          />
          <div className="relative bg-white w-full max-w-md p-6 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h3 className="text-base font-black uppercase text-brand-black">
                  {returnReviewAction === 'approve'
                    ? 'Approve Customer Return'
                    : returnReviewAction === 'mark_received'
                    ? 'Mark Return Received at Store'
                    : 'Reject Return Request'}
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Order #{returnReviewOrder.orderNumber} · {returnReviewOrder.customer.name}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingReturnReview}
                onClick={() => setReturnReviewOrder(null)}
              >
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturnReview} className="mt-4 space-y-3 text-xs">
              <div className="p-3 bg-neutral-50 border border-neutral-200 space-y-1">
                <strong className="uppercase text-[10px] text-neutral-500 block">
                  Customer Reason
                </strong>
                <p className="text-neutral-800">{returnReviewOrder.returnReason || '—'}</p>
                {returnReviewOrder.returnDeliveryMode && (
                  <p className="text-[11px] text-neutral-700 pt-1 border-t border-neutral-200 mt-1">
                    <strong>Dispatch:</strong>{' '}
                    {returnReviewOrder.returnDeliveryMode === 'courier'
                      ? `${returnReviewOrder.returnCourierName} (Tracking: ${returnReviewOrder.returnTrackingNumber})`
                      : 'Customer Self Store Drop-off'}
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  Store Message / Instructions to Customer{' '}
                  {returnReviewAction === 'reject' ? '*' : '(Optional)'}
                </label>
                <textarea
                  rows={3}
                  required={returnReviewAction === 'reject'}
                  value={returnAdminNoteInput}
                  onChange={(e) => setReturnAdminNoteInput(e.target.value)}
                  className="w-full border p-2.5 bg-neutral-50"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  disabled={isSubmittingReturnReview}
                  onClick={() => setReturnReviewOrder(null)}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReturnReview}
                  className={`flex-1 py-2.5 text-xs text-center font-bold uppercase text-white disabled:opacity-50 ${
                    returnReviewAction === 'reject'
                      ? 'bg-red-700 hover:bg-red-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {isSubmittingReturnReview
                    ? 'Saving...'
                    : returnReviewAction === 'approve'
                    ? 'Approve & Allow Dispatch'
                    : returnReviewAction === 'mark_received'
                    ? 'Confirm Received at Store'
                    : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RETURN PHOTO LIGHTBOX */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div className="relative max-w-2xl max-h-[85vh] bg-white p-2 border border-neutral-700">
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute -top-3 -right-3 w-7 h-7 bg-brand-red text-white rounded-full flex items-center justify-center shadow"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewPhotoUrl}
              alt="Customer return condition proof"
              className="max-h-[80vh] max-w-full object-contain"
            />
          </div>
        </div>
      )}

      {/* MANUAL COURIER BOOKING / SHIPMENT MODAL */}
      {selectedShipmentOrder && (
        <AdminShipmentModal
          order={selectedShipmentOrder}
          onClose={() => setSelectedShipmentOrder(null)}
          onOrderUpdated={(updated) => {
            setAdminOrders((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
          }}
        />
      )}
    </div>
  );
}
