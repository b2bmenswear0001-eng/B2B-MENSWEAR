'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Product,
  Category,
  CartItem,
  Order,
  ProductReview,
  ReviewStatus,
  Banner,
  UserProfile,
  CustomerAddress,
  DeliveryProvider,
  DeliveryMethodCode,
  ShippingSettings,
  StoreLocation,
  SiteSettings,
  ServerQuoteResult,
  PaymentMethod,
} from '@/types';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { apiRequest } from '@/lib/apiClient';
import { matchesFreeShippingThreshold } from '@/lib/geo';
import {
  productFromRow,
  categoryFromRow, categoryToRow,
  reviewFromRow,
  bannerFromRow, bannerToRow,
  siteSettingsFromRow,
} from '@/lib/supabaseMappers';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_HERO_IMAGE_URL,
  SITE_SETTINGS_BROADCAST_CHANNEL,
  THEME_ACCENT_STORAGE_KEY,
  applyAccentThemeToDocument,
} from '@/lib/theme';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextType {
  // Products
  products: Product[];
  addProduct: (product: Omit<Product, 'id' | 'createdAt'>) => Promise<Product | null>;
  updateProduct: (id: string, product: Partial<Product>) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  getProductBySlug: (slug: string) => Product | undefined;
  getProductById: (id: string) => Product | undefined;

  // Categories
  categories: Category[];
  addCategory: (category: Omit<Category, 'id'>) => Category;
  updateCategory: (id: string, category: Partial<Category>) => void;
  deleteCategory: (id: string) => void;

  // Cart
  cart: CartItem[];
  addToCart: (product: Product, size: string, color: string, quantity?: number) => boolean;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  cartCount: number;
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  total: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;

  // Wishlist
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;

  // Delivery, Pickup & Site Settings (from Supabase via server API)
  deliveryProviders: DeliveryProvider[];
  shippingSettings: ShippingSettings;
  primaryStore: StoreLocation;
  siteSettings: SiteSettings;
  deliveryConfigReady: boolean;
  refreshDeliveryConfig: () => Promise<void>;
  applyLocalSiteSettings: (nextSettings: SiteSettings) => void;
  refreshProducts: () => Promise<void>;

  // Orders
  orders: Order[];
  refreshMyOrders: () => Promise<void>;
  submitVerifiedOrder: (payload: {
    customer: { name: string; email: string; phone: string };
    shippingAddress: CustomerAddress;
    deliveryMethodCode: DeliveryMethodCode;
    pincode?: string;
    customerLatitude?: number | null;
    customerLongitude?: number | null;
    paymentMethod: PaymentMethod;
    callConfirmationRequested?: boolean;
    clientSubmittedShippingFee?: number;
    clientSubmittedTotal?: number;
  }) => Promise<{
    ok: boolean;
    order?: Order;
    error?: string;
    code?: string;
    recalculatedQuote?: ServerQuoteResult;
  }>;
  updateOrderStatus: (orderId: string, status: Order['orderStatus']) => Promise<boolean>;
  getOrderById: (orderId: string) => Order | undefined;

  // Reviews
  reviews: ProductReview[];
  catalogReady: boolean;
  refreshReviews: () => Promise<void>;
  refreshAdminReviews: () => Promise<void>;
  addReview: (review: {
    productId: string;
    userName: string;
    rating: number;
    title: string;
    comment: string;
  }) => Promise<{ ok: boolean; review?: ProductReview; message?: string; error?: string }>;
  moderateReview: (
    reviewId: string,
    status: ReviewStatus,
    adminNote?: string
  ) => Promise<{ ok: boolean; review?: ProductReview; error?: string }>;
  deleteReview: (reviewId: string) => Promise<boolean>;
  getProductReviews: (productId: string) => ProductReview[];
  getMyProductReviews: (productId: string) => ProductReview[];
  getProductRatingStats: (productId: string) => { rating: number; reviewCount: number };

  // Banners
  banners: Banner[];
  updateBanner: (id: string, banner: Partial<Banner>) => void;
  addBanner: (banner: Omit<Banner, 'id'>) => Banner;
  deleteBanner: (id: string) => void;

  // User & Auth (Supabase Auth)
  user: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  adminAuthReady: boolean;
  refreshAdminSession: (accessToken?: string) => Promise<boolean>;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  login: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    message: string;
    requires2FA?: boolean;
    challengeToken?: string;
    maskedEmail?: string;
    enforcedGlobally?: boolean;
    suggest2FA?: boolean;
  }>;
  completeAuthSession: (session: { access_token: string; refresh_token: string }) => Promise<void>;
  register: (email: string, password: string, name: string, phone?: string) => Promise<{ success: boolean; message: string }>;
  loginWithOAuth: (provider: 'google', redirectPath?: string) => Promise<{ success: boolean; message: string }>;
  sendPasswordResetEmail: (email: string) => Promise<{ success: boolean; message: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  updateProfile: (profile: Partial<UserProfile>) => void;
  addAddress: (address: Omit<CustomerAddress, 'id'>) => void;
  removeAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;

  // Quick View
  quickViewProduct: Product | null;
  setQuickViewProduct: (product: Product | null) => void;

  // Search & Navigation
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // UI Toasts
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  removeToast: (id: string) => void;

  // Helper
  formatPrice: (amount: number) => string;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const LOCAL_STORAGE_PREFIX = 'b2b_mens_wear_';

/** Computes average star rating and review count strictly from approved reviews for a single product. */
function computeProductReviewStats(
  productId: string,
  allReviews: ProductReview[]
): { rating: number; reviewCount: number } {
  const matching = allReviews.filter(
    (r) => r.productId === productId && r.status === 'approved'
  );
  if (matching.length === 0) {
    return { rating: 0, reviewCount: 0 };
  }
  const sum = matching.reduce((acc, r) => acc + r.rating, 0);
  return {
    rating: parseFloat((sum / matching.length).toFixed(1)),
    reviewCount: matching.length,
  };
}

/** Syncs every product's rating and reviewCount against loaded reviews. */
function syncProductsWithReviews(prods: Product[], allReviews: ProductReview[]): Product[] {
  return prods.map((p) => {
    const stats = computeProductReviewStats(p.id, allReviews);
    return { ...p, ...stats };
  });
}

const DEFAULT_STORE_SHIPPING: ShippingSettings = {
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

const DEFAULT_PRIMARY_STORE: StoreLocation = {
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
  pickupInstructions: '',
  contactPhone: '',
  contactEmail: '',
};

const DEFAULT_SITE_CFG: SiteSettings = {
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
  accentColor: DEFAULT_ACCENT_COLOR,
  heroBadge: 'NEW SEASON',
  heroTitle: 'STYLE THAT DEFINES YOU.',
  heroHighlightWord: 'DEFINES',
  heroSubtitle:
    'Discover precision-tailored menswear crafted from Supima cotton, Italian wool and Japanese denim.',
  heroPrimaryCtaText: 'Shop Now',
  heroPrimaryCtaLink: '/shop',
  heroSecondaryCtaText: 'Explore Collection',
  heroSecondaryCtaLink: '/categories',
  heroImageUrl: DEFAULT_HERO_IMAGE_URL,
  editorialAtelierBadge: 'Direct From Atelier',
  editorialAtelierText:
    'Eliminating traditional middleman markups so you experience bespoke-grade tailoring at fair prices.',
  editorialEyebrow: 'The B2B Difference',
  editorialTitle: 'Precision Engineering In Every Stitch',
  editorialSubtitle:
    'At B2B Mens Wear, we do not follow fleeting fads. We design enduring menswear silhouettes cut with architectural precision. Every button is hand-anchored, every seam is micro-finished, and every textile is tested for lifelong durability.',
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAuthReady, setAdminAuthReady] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [deliveryProviders, setDeliveryProviders] = useState<DeliveryProvider[]>([]);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings>(DEFAULT_STORE_SHIPPING);
  const [primaryStore, setPrimaryStore] = useState<StoreLocation>(DEFAULT_PRIMARY_STORE);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_CFG);
  const [deliveryConfigReady, setDeliveryConfigReady] = useState(false);

  // UI states
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Toast notifier
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const applyLocalSiteSettings = (nextSettings: SiteSettings) => {
    setSiteSettings(nextSettings);
    applyAccentThemeToDocument(nextSettings.accentColor || DEFAULT_ACCENT_COLOR);
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel(SITE_SETTINGS_BROADCAST_CHANNEL);
        ch.postMessage({ type: 'siteSettingsUpdated', siteSettings: nextSettings });
        ch.close();
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
  };

  const refreshDeliveryConfig = async () => {
    try {
      const res = await fetch('/api/delivery/config', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.providers)) setDeliveryProviders(data.providers);
      if (data.settings) setShippingSettings(data.settings);
      if (data.primaryStore) setPrimaryStore(data.primaryStore);
      if (data.siteSettings) {
        setSiteSettings(data.siteSettings);
        applyAccentThemeToDocument(data.siteSettings.accentColor || DEFAULT_ACCENT_COLOR);
      }
    } catch (e) {
      console.error('Failed to load delivery configuration:', e);
    } finally {
      setDeliveryConfigReady(true);
    }
  };

  const refreshProducts = async () => {
    const client = supabase;
    if (!isSupabaseConfigured() || !client) return;
    const { data, error } = await client.from('products').select('*').order('created_at', { ascending: false });
    if (!error && data) {
      setProducts(syncProductsWithReviews(data.map(productFromRow), reviews));
    }
  };

  const refreshMyOrders = async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setOrders([]);
      return;
    }
    const { data: sess } = await supabase.auth.getSession();
    if (!sess?.session?.access_token) {
      setOrders([]);
      return;
    }
    const res = await apiRequest<{ orders?: Order[] }>('/api/orders/my', { cache: 'no-store' });
    if (res.ok && Array.isArray(res.data.orders)) {
      setOrders(res.data.orders);
    }
  };

  const refreshReviews = async () => {
    const client = supabase;
    if (!isSupabaseConfigured() || !client) return;
    const { data, error } = await client
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Failed to refresh reviews:', error);
      return;
    }
    const loaded = (data ?? []).map(reviewFromRow);
    setReviews(loaded);
    setProducts((prev) => syncProductsWithReviews(prev, loaded));
  };

  const refreshAdminReviews = async () => {
    const res = await apiRequest<{ reviews?: ProductReview[] }>('/api/admin/reviews', {
      cache: 'no-store',
    });
    if (res.ok && Array.isArray(res.data.reviews)) {
      const loaded = res.data.reviews;
      setReviews(loaded);
      setProducts((prev) => syncProductsWithReviews(prev, loaded));
    }
  };

  // Keep document root CSS variables synchronized with configured site theme accent color
  useEffect(() => {
    applyAccentThemeToDocument(siteSettings.accentColor || DEFAULT_ACCENT_COLOR);
  }, [siteSettings.accentColor]);

  // Apply fast cached accent hint on initial mount & subscribe to immediate live updates across all users
  useEffect(() => {
    try {
      const hint = localStorage.getItem(THEME_ACCENT_STORAGE_KEY);
      if (hint) applyAccentThemeToDocument(hint, false);
    } catch {
      // Ignore storage access errors
    }

    refreshDeliveryConfig();

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshDeliveryConfig();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel(SITE_SETTINGS_BROADCAST_CHANNEL);
        bc.onmessage = (event) => {
          if (event?.data?.type === 'siteSettingsUpdated' && event.data.siteSettings) {
            setSiteSettings(event.data.siteSettings);
            applyAccentThemeToDocument(event.data.siteSettings.accentColor || DEFAULT_ACCENT_COLOR);
          }
        };
      } catch {
        bc = null;
      }
    }

    const client = supabase;
    let realtimeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (isSupabaseConfigured() && client) {
      realtimeChannel = client
        .channel('public-site-settings-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'site_settings' },
          (payload) => {
            const row = payload?.new as Record<string, any> | undefined;
            if (row && (row.singleton_key === 'default' || row.id)) {
              const updated = siteSettingsFromRow(row);
              setSiteSettings(updated);
              applyAccentThemeToDocument(updated.accentColor || DEFAULT_ACCENT_COLOR);
            } else {
              refreshDeliveryConfig();
            }
          }
        )
        .subscribe();
    }

    if (!isSupabaseConfigured() || !client) {
      setCatalogReady(true);
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', handleVisibilityOrFocus);
          document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        }
        bc?.close();
      };
    }

    const loadRemoteData = async () => {
      try {
        const [productsRes, categoriesRes, reviewsRes, bannersRes] =
          await Promise.all([
            client.from('products').select('*').order('created_at', { ascending: false }),
            client.from('categories').select('*'),
            client.from('reviews').select('*').order('created_at', { ascending: false }),
            client.from('banners').select('*'),
          ]);

        const loadedReviews = reviewsRes.error ? [] : (reviewsRes.data ?? []).map(reviewFromRow);
        if (reviewsRes.error) console.error('Failed to load reviews:', reviewsRes.error);
        else setReviews(loadedReviews);

        if (productsRes.error) {
          console.error('Failed to load products:', productsRes.error);
        } else {
          const loadedProducts = (productsRes.data ?? []).map(productFromRow);
          setProducts(
            reviewsRes.error ? loadedProducts : syncProductsWithReviews(loadedProducts, loadedReviews)
          );
        }

        if (categoriesRes.error) console.error('Failed to load categories:', categoriesRes.error);
        else setCategories((categoriesRes.data ?? []).map(categoryFromRow));

        if (bannersRes.error) console.error('Failed to load banners:', bannersRes.error);
        else setBanners((bannersRes.data ?? []).map(bannerFromRow));
      } finally {
        setCatalogReady(true);
      }
    };

    loadRemoteData();

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      bc?.close();
      if (realtimeChannel && client) {
        client.removeChannel(realtimeChannel);
      }
    };
  }, []);

  // Hydrate client-only state from localStorage on mount
  useEffect(() => {
    try {
      const storedCart = localStorage.getItem(LOCAL_STORAGE_PREFIX + 'cart');
      if (storedCart) setCart(JSON.parse(storedCart));

      const storedWishlist = localStorage.getItem(LOCAL_STORAGE_PREFIX + 'wishlist');
      if (storedWishlist) setWishlist(JSON.parse(storedWishlist));
    } catch (e) {
      console.warn('LocalStorage hydration error:', e);
    }
  }, []);

  // Supabase Auth: restore session and keep `user` in sync
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      setAuthReady(true);
      return;
    }

    const applyAuthUser = (authUser: any) => {
      if (!authUser) {
        setUser(null);
        return;
      }
      let stored: any = null;
      try {
        stored = JSON.parse(localStorage.getItem(LOCAL_STORAGE_PREFIX + 'profile_' + authUser.id) || 'null');
      } catch (e) {}
      setUser({
        id: authUser.id,
        email: authUser.email || '',
        name:
          stored?.name ||
          authUser.user_metadata?.full_name ||
          authUser.user_metadata?.name ||
          (authUser.email ? authUser.email.split('@')[0] : 'Customer'),
        phone: stored?.phone || authUser.user_metadata?.phone || '',
        avatar: authUser.user_metadata?.avatar_url || stored?.avatar,
        addresses: Array.isArray(stored?.addresses) ? stored.addresses : [],
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      applyAuthUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      applyAuthUser(session?.user ?? null);
      setAuthReady(true);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshAdminSession = async (accessToken?: string): Promise<boolean> => {
    try {
      const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
      const res = await apiRequest<{ isAdmin?: boolean }>('/api/admin/session', {
        cache: 'no-store',
        ...(headers ? { headers } : {}),
      });
      const verified = Boolean(res.ok && res.data?.isAdmin);
      setIsAdmin(verified);
      return verified;
    } catch {
      setIsAdmin(false);
      return false;
    } finally {
      setAdminAuthReady(true);
    }
  };

  // Load only authenticated user's own orders, verify server admin status, and load scoped reviews
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    if (user?.id) {
      setAdminAuthReady(false);
      refreshMyOrders();
      apiRequest<{ isAdmin?: boolean }>('/api/admin/session', { cache: 'no-store' })
        .then((res) => {
          if (!active) return;
          setIsAdmin(Boolean(res.ok && res.data?.isAdmin));
          setAdminAuthReady(true);
        })
        .catch(() => {
          if (!active) return;
          setIsAdmin(false);
          setAdminAuthReady(true);
        });
    } else {
      setOrders([]);
      setIsAdmin(false);
      setAdminAuthReady(true);
    }
    refreshReviews();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.id]);

  // Sync client-only state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_PREFIX + 'cart', JSON.stringify(cart));
    } catch (e) {}
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_PREFIX + 'wishlist', JSON.stringify(wishlist));
    } catch (e) {}
  }, [wishlist]);

  useEffect(() => {
    try {
      if (user) {
        // Persist profile extras (name/phone/addresses) per Supabase auth user
        localStorage.setItem(
          LOCAL_STORAGE_PREFIX + 'profile_' + user.id,
          JSON.stringify({
            name: user.name,
            phone: user.phone,
            avatar: user.avatar,
            addresses: user.addresses,
          })
        );
      }
    } catch (e) {}
  }, [user]);

  // Products CRUD (Server-verified via /api/admin/products)
  const addProduct = async (newProdData: Omit<Product, 'id' | 'createdAt'>): Promise<Product | null> => {
    const res = await apiRequest<{ ok?: boolean; product?: Product; error?: string }>(
      '/api/admin/products',
      {
        method: 'POST',
        body: JSON.stringify(newProdData),
      }
    );

    if (!res.ok || !res.data.product) {
      showToast(res.data.error || 'Failed to create product in database', 'error');
      return null;
    }

    const createdProd = res.data.product;
    setProducts((prev) => [createdProd, ...prev.filter((p) => p.id !== createdProd.id)]);
    showToast(`Product "${createdProd.name}" created & synced`, 'success');
    return createdProd;
  };

  const updateProduct = async (id: string, updated: Partial<Product>): Promise<boolean> => {
    const res = await apiRequest<{ ok?: boolean; product?: Product; error?: string }>(
      '/api/admin/products',
      {
        method: 'PUT',
        body: JSON.stringify({ id, ...updated }),
      }
    );

    if (!res.ok || !res.data.product) {
      showToast(res.data.error || 'Failed to update product in database', 'error');
      return false;
    }

    const savedProd = res.data.product;
    setProducts((prev) => prev.map((p) => (p.id === id ? savedProd : p)));
    showToast('Product updated & synced', 'success');
    return true;
  };

  const deleteProduct = async (id: string): Promise<boolean> => {
    const res = await apiRequest<{ ok?: boolean; error?: string }>(
      `/api/admin/products?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );

    if (!res.ok) {
      showToast(res.data.error || 'Failed to delete product from database', 'error');
      return false;
    }

    setProducts((prev) => prev.filter((p) => p.id !== id));
    setReviews((prev) => prev.filter((r) => r.productId !== id));
    showToast('Product removed', 'info');
    return true;
  };

  const getProductBySlug = (slug: string) => {
    return products.find((p) => p.slug === slug || p.id === slug);
  };

  const getProductById = (id: string) => {
    return products.find((p) => p.id === id);
  };

  // Categories CRUD
  const addCategory = (categoryData: Omit<Category, 'id'>): Category => {
    const id = 'cat-' + Date.now();
    const newCat = { ...categoryData, id };
    setCategories((prev) => [...prev, newCat]);

    if (supabase) {
      supabase
        .from('categories')
        .insert({ ...categoryToRow(newCat), created_at: new Date().toISOString() })
        .then(({ error }) => {
          if (error) {
            console.error('Failed to save category:', error);
            showToast('Failed to save category to database', 'error');
          }
        });
    }

    showToast(`Category "${newCat.name}" added`, 'success');
    return newCat;
  };

  const updateCategory = (id: string, updated: Partial<Category>) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updated } : c))
    );

    if (supabase) {
      supabase
        .from('categories')
        .update(categoryToRow(updated))
        .eq('id', id)
        .then(({ error }) => {
          if (error) {
            console.error('Failed to update category:', error);
            showToast('Failed to update category in database', 'error');
          }
        });
    }

    showToast('Category updated', 'success');
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));

    if (supabase) {
      supabase
        .from('categories')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) {
            console.error('Failed to delete category:', error);
            showToast('Failed to delete category from database', 'error');
          }
        });
    }

    showToast('Category removed', 'info');
  };

  // Cart operations (authentication required)
  const addToCart = (product: Product, size: string, color: string, quantity = 1): boolean => {
    if (!user) {
      showToast('Please sign in to add items to your cart and shop.', 'info');
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname + window.location.search;
        router.push(`/account?redirect=${encodeURIComponent(currentPath)}`);
      }
      return false;
    }

    const cartItemId = `${product.id}_${size}_${color}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === cartItemId);
      if (existing) {
        const newQty = Math.min(existing.quantity + quantity, product.stock);
        return prev.map((item) =>
          item.id === cartItemId ? { ...item, quantity: newQty } : item
        );
      }
      const newItem: CartItem = {
        id: cartItemId,
        productId: product.id,
        name: product.name,
        price: product.price,
        originalPrice: product.originalPrice,
        image: product.images[0],
        size,
        color,
        quantity,
        maxStock: product.stock,
      };
      return [...prev, newItem];
    });
    showToast(`Added "${product.name}" (${size}) to cart`, 'success');
    return true;
  };

  const updateCartQuantity = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.id === cartItemId
          ? { ...item, quantity: Math.min(quantity, item.maxStock) }
          : item
      )
    );
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== cartItemId));
    showToast('Item removed from cart', 'info');
  };

  const clearCart = () => {
    setCart([]);
  };

  // Cart calculations
  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discount = 0;

  // Estimated shipping fee preview from configured rules (authoritatively recomputed on server at checkout)
  const qualifyingSubtotal = subtotal;

  const qualifiesFreeCourierPreview =
    shippingSettings.freeShippingEnabled &&
    matchesFreeShippingThreshold(
      qualifyingSubtotal,
      shippingSettings.freeShippingThreshold,
      shippingSettings.thresholdOperator
    );

  const defaultPreviewCourierCharge =
    deliveryProviders.length > 0
      ? Math.min(...deliveryProviders.filter((p) => p.isEnabled).map((p) => p.defaultShippingCharge))
      : 90;

  const shippingFee =
    subtotal === 0
      ? 0
      : qualifiesFreeCourierPreview
      ? 0
      : Number.isFinite(defaultPreviewCourierCharge)
      ? defaultPreviewCourierCharge
      : 0;

  // Authoritative total formula: SUBTOTAL + SHIPPING CHARGE = FINAL AMOUNT
  const tax = 0;
  const total = Math.max(0, subtotal + shippingFee);

  // Wishlist operations
  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast('Removed from wishlist', 'info');
        return prev.filter((id) => id !== productId);
      } else {
        showToast('Saved to your wishlist', 'success');
        return [...prev, productId];
      }
    });
  };

  const isInWishlist = (productId: string) => wishlist.includes(productId);

  // Orders (Server-verified creation & authenticated tracking)
  const submitVerifiedOrder: StoreContextType['submitVerifiedOrder'] = async (payload) => {
    const res = await apiRequest<{
      order?: Order;
      recalculatedQuote?: ServerQuoteResult;
    }>('/api/orders/create', {
      method: 'POST',
      body: JSON.stringify({
        customer: payload.customer,
        shippingAddress: payload.shippingAddress,
        items: cart.map((i) => ({
          productId: i.productId,
          size: i.size,
          color: i.color,
          quantity: i.quantity,
        })),
        deliveryMethodCode: payload.deliveryMethodCode,
        pincode: payload.pincode ?? payload.shippingAddress.pincode,
        customerLatitude: payload.customerLatitude ?? null,
        customerLongitude: payload.customerLongitude ?? null,
        paymentMethod: payload.paymentMethod,
        callConfirmationRequested: payload.callConfirmationRequested ?? true,
        clientSubmittedShippingFee: payload.clientSubmittedShippingFee,
        clientSubmittedTotal: payload.clientSubmittedTotal,
      }),
    });

    if (!res.ok || !res.data.order) {
      return {
        ok: false,
        error: res.data.error || 'Could not place order.',
        code: res.data.code,
        recalculatedQuote: res.data.recalculatedQuote,
      };
    }

    const createdOrder = res.data.order;
    setOrders((prev) => [createdOrder, ...prev.filter((o) => o.id !== createdOrder.id)]);
    clearCart();
    refreshProducts();
    return { ok: true, order: createdOrder };
  };

  const updateOrderStatus = async (orderId: string, status: Order['orderStatus']): Promise<boolean> => {
    const res = await apiRequest<{ order?: Order }>('/api/admin/orders', {
      method: 'PATCH',
      body: JSON.stringify({ orderId, orderStatus: status }),
    });

    if (!res.ok || !res.data.order) {
      showToast(res.data.error || 'Failed to update order status', 'error');
      return false;
    }

    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.data.order! : o)));
    showToast(`Order status updated to ${status}`, 'success');
    return true;
  };

  const getOrderById = (orderId: string) => {
    return orders.find((o) => o.id === orderId || o.orderNumber === orderId);
  };

  // Updates in-memory product ratings immediately after review submission; Postgres trigger persists in DB
  const syncSingleProductRating = (productId: string, nextReviews: ProductReview[]) => {
    const stats = computeProductReviewStats(productId, nextReviews);
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, ...stats } : p))
    );
  };

  // Reviews (Real moderated flow backed by server APIs + Postgres RLS)
  const addReview = async (reviewData: {
    productId: string;
    userName: string;
    rating: number;
    title: string;
    comment: string;
  }): Promise<{ ok: boolean; review?: ProductReview; message?: string; error?: string }> => {
    if (!user) {
      const error = 'Please sign in to submit a customer review.';
      showToast(error, 'error');
      return { ok: false, error };
    }

    const res = await apiRequest<{ review?: ProductReview; message?: string }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(reviewData),
    });

    if (!res.ok || !res.data.review) {
      const error = res.data.error || 'Failed to save review to database';
      showToast(error, 'error');
      return { ok: false, error };
    }

    const savedReview = res.data.review;
    setReviews((prev) => [savedReview, ...prev]);
    const message =
      res.data.message || 'Thank you! Your review has been submitted and awaits admin approval.';
    showToast(message, 'success');
    return { ok: true, review: savedReview, message };
  };

  const moderateReview = async (
    reviewId: string,
    status: ReviewStatus,
    adminNote?: string
  ): Promise<{ ok: boolean; review?: ProductReview; error?: string }> => {
    const res = await apiRequest<{
      review?: ProductReview;
      productStats?: { productId: string; rating: number; reviewCount: number };
    }>('/api/admin/reviews', {
      method: 'PATCH',
      body: JSON.stringify({ reviewId, status, adminNote }),
    });

    if (!res.ok || !res.data.review) {
      const error = res.data.error || 'Failed to update review approval status';
      showToast(error, 'error');
      return { ok: false, error };
    }

    const updatedReview = res.data.review;
    const nextReviews = reviews.some((r) => r.id === reviewId)
      ? reviews.map((r) => (r.id === reviewId ? updatedReview : r))
      : [updatedReview, ...reviews];

    setReviews(nextReviews);
    syncSingleProductRating(updatedReview.productId, nextReviews);

    const feedback =
      status === 'approved'
        ? 'Review approved and published'
        : status === 'rejected'
          ? 'Review rejected and hidden'
          : 'Review returned to pending approval';
    showToast(feedback, status === 'approved' ? 'success' : 'info');
    return { ok: true, review: updatedReview };
  };

  const deleteReview = async (reviewId: string): Promise<boolean> => {
    const target = reviews.find((r) => r.id === reviewId);
    const res = await apiRequest<{ deletedId?: string }>(
      `/api/reviews?id=${encodeURIComponent(reviewId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      showToast(res.data.error || 'Failed to delete review from database', 'error');
      return false;
    }

    const nextReviews = reviews.filter((r) => r.id !== reviewId);
    setReviews(nextReviews);
    if (target) {
      syncSingleProductRating(target.productId, nextReviews);
    }
    showToast('Review removed', 'info');
    return true;
  };

  const getProductReviews = (productId: string) => {
    return reviews
      .filter((r) => r.productId === productId && r.status === 'approved')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  const getMyProductReviews = (productId: string) => {
    if (!user?.id) return [];
    return reviews
      .filter((r) => r.productId === productId && r.userId === user.id && r.status !== 'approved')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  const getProductRatingStats = (productId: string) => {
    return computeProductReviewStats(productId, reviews);
  };

  // Banners
  const updateBanner = (id: string, bannerData: Partial<Banner>) => {
    setBanners((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...bannerData } : b))
    );

    if (supabase) {
      supabase
        .from('banners')
        .update(bannerToRow(bannerData))
        .eq('id', id)
        .then(({ error }) => {
          if (error) {
            console.error('Failed to update banner:', error);
            showToast('Failed to update banner in database', 'error');
          }
        });
    }

    showToast('Banner updated', 'success');
  };

  const addBanner = (bannerData: Omit<Banner, 'id'>): Banner => {
    const id = 'banner-' + Date.now();
    const newBanner = { ...bannerData, id };
    setBanners((prev) => [...prev, newBanner]);

    if (supabase) {
      supabase
        .from('banners')
        .insert({ ...bannerToRow(newBanner), created_at: new Date().toISOString() })
        .then(({ error }) => {
          if (error) {
            console.error('Failed to save banner:', error);
            showToast('Failed to save banner to database', 'error');
          }
        });
    }

    showToast('Banner added', 'success');
    return newBanner;
  };

  const deleteBanner = (id: string) => {
    setBanners((prev) => prev.filter((b) => b.id !== id));

    if (supabase) {
      supabase
        .from('banners')
        .delete()
        .eq('id', id)
        .then(({ error }) => {
          if (error) {
            console.error('Failed to delete banner:', error);
            showToast('Failed to delete banner from database', 'error');
          }
        });
    }

    showToast('Banner removed', 'info');
  };

  // Auth & Profile (Supabase Auth + Server Email OTP / 2F-Verify)
  const completeAuthSession = async (session: { access_token: string; refresh_token: string }) => {
    if (!supabase) return;
    await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
  };

  const login = async (
    email: string,
    password: string
  ): Promise<{
    success: boolean;
    message: string;
    requires2FA?: boolean;
    challengeToken?: string;
    maskedEmail?: string;
    enforcedGlobally?: boolean;
    suggest2FA?: boolean;
  }> => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Authentication is not configured' };
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        return { success: false, message: data?.error || 'Invalid login credentials.' };
      }

      if (data.requires2FA) {
        return {
          success: true,
          requires2FA: true,
          challengeToken: data.challengeToken,
          maskedEmail: data.maskedEmail,
          enforcedGlobally: Boolean(data.enforcedGlobally),
          message: data.message || '2F-Verify code sent to your email.',
        };
      }

      if (data.session?.access_token && data.session?.refresh_token) {
        await completeAuthSession(data.session);
      }

      return {
        success: true,
        requires2FA: false,
        suggest2FA: Boolean(data.suggest2FA),
        message: data.message || 'Signed in successfully',
      };
    } catch {
      return { success: false, message: 'Unable to sign in right now. Please retry.' };
    }
  };

  const register = async (
    email: string,
    password: string,
    name: string,
    phone?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Authentication is not configured' };
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name, phone: phone || '' },
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin + '/account' : undefined,
      },
    });
    if (error) return { success: false, message: error.message };
    if (!data.session) {
      return { success: true, message: 'Account created — please check your email to confirm, then sign in.' };
    }
    return { success: true, message: 'Account created successfully' };
  };

  const loginWithOAuth = async (
    provider: 'google',
    redirectPath?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Authentication is not configured' };
    }
    if (typeof window !== 'undefined' && redirectPath && redirectPath.startsWith('/') && !redirectPath.startsWith('//')) {
      try {
        sessionStorage.setItem(LOCAL_STORAGE_PREFIX + 'post_auth_redirect', redirectPath);
      } catch (e) {}
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: typeof window !== 'undefined' ? window.location.origin + '/account' : undefined,
      },
    });
    if (error) return { success: false, message: error.message };
    return { success: true, message: 'Redirecting to provider...' };
  };

  const sendPasswordResetEmail = async (email: string): Promise<{ success: boolean; message: string }> => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Authentication is not configured' };
    }
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, message: 'Please enter your email address' };
    }
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/account?mode=reset-password` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) return { success: false, message: error.message };
    return {
      success: true,
      message: 'Password reset email sent! Check your inbox and follow the link.',
    };
  };

  const updatePassword = async (newPassword: string): Promise<{ success: boolean; message: string }> => {
    if (!isSupabaseConfigured() || !supabase) {
      return { success: false, message: 'Authentication is not configured' };
    }
    if (newPassword.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { success: false, message: error.message };
    setIsPasswordRecovery(false);
    return { success: true, message: 'Your password has been updated successfully.' };
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  const logout = async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    setAdminAuthReady(true);
    setIsPasswordRecovery(false);
    showToast('Logged out successfully', 'info');
  };

  const updateProfile = (profileData: Partial<UserProfile>) => {
    if (!user) return;
    setUser({ ...user, ...profileData });
    showToast('Profile updated', 'success');
  };

  const addAddress = (addrData: Omit<CustomerAddress, 'id'>) => {
    if (!user) return;
    const id = 'addr-' + Date.now();
    const newAddr = { ...addrData, id };
    const updated = [...user.addresses, newAddr];
    setUser({ ...user, addresses: updated });
    showToast('Address saved', 'success');
  };

  const removeAddress = (id: string) => {
    if (!user) return;
    setUser({
      ...user,
      addresses: user.addresses.filter((a) => a.id !== id),
    });
    showToast('Address deleted', 'info');
  };

  const setDefaultAddress = (id: string) => {
    if (!user) return;
    setUser({
      ...user,
      addresses: user.addresses.map((a) => ({
        ...a,
        isDefault: a.id === id,
      })),
    });
    showToast('Default address updated', 'success');
  };

  // Helper
  const formatPrice = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        getProductBySlug,
        getProductById,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        cartCount,
        subtotal,
        discount,
        shippingFee,
        tax,
        total,
        isCartOpen,
        setIsCartOpen,
        wishlist,
        toggleWishlist,
        isInWishlist,
        deliveryProviders,
        shippingSettings,
        primaryStore,
        siteSettings,
        deliveryConfigReady,
        refreshDeliveryConfig,
        applyLocalSiteSettings,
        refreshProducts,
        orders,
        refreshMyOrders,
        submitVerifiedOrder,
        updateOrderStatus,
        getOrderById,
        reviews,
        catalogReady,
        refreshReviews,
        refreshAdminReviews,
        addReview,
        moderateReview,
        deleteReview,
        getProductReviews,
        getMyProductReviews,
        getProductRatingStats,
        banners,
        updateBanner,
        addBanner,
        deleteBanner,
        user,
        authReady,
        isAdmin,
        adminAuthReady,
        refreshAdminSession,
        isPasswordRecovery,
        clearPasswordRecovery,
        login,
        completeAuthSession,
        register,
        loginWithOAuth,
        sendPasswordResetEmail,
        updatePassword,
        logout,
        updateProfile,
        addAddress,
        removeAddress,
        setDefaultAddress,
        quickViewProduct,
        setQuickViewProduct,
        isSearchOpen,
        setIsSearchOpen,
        searchQuery,
        setSearchQuery,
        toasts,
        showToast,
        removeToast,
        formatPrice,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
