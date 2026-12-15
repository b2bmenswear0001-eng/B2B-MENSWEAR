'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { supabase } from '@/lib/supabase';
import { apiRequest } from '@/lib/apiClient';
import { openCashfreeModalCheckout } from '@/lib/cashfreeClient';
import { buildSafeTrackingLink } from '@/lib/geo';
import { getAutoPaymentBadge, getAutoReturnSummaryText } from '@/lib/orderStatus';
import { 
  User, 
  Package, 
  Heart, 
  MapPin, 
  LogOut, 
  CheckCircle2, 
  Clock, 
  Truck, 
  ShoppingBag, 
  Trash2, 
  Plus, 
  ChevronRight,
  ShieldCheck,
  Calendar,
  Eye,
  X,
  KeyRound,
  Mail,
  Loader2,
  Copy,
  ExternalLink,
  PhoneCall,
  RotateCcw,
  CreditCard,
  Camera,
  Upload,
  Store
} from 'lucide-react';
import { CustomerAddress, Order } from '@/types';

// Prevent React Strict Mode double-invocation from consuming single-use recovery token hashes twice
const attemptedTokenHashes = new Set<string>();

function AccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { 
    user, 
    authReady,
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
    orders, 
    deliveryProviders,
    primaryStore,
    refreshMyOrders,
    wishlist, 
    toggleWishlist, 
    products, 
    addToCart, 
    formatPrice,
    showToast 
  } = useStore();

  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'wishlist' | 'addresses'>('orders');
  
  // Auth form & Email OTP / 2F-Verify states
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [resetEmailSentMessage, setResetEmailSentMessage] = useState('');

  // Pending Email OTP challenge (Signup / Email OTP Login / 2F-Verify Login / Forgot Password OTP)
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpPurpose, setOtpPurpose] = useState<'signup' | 'login_otp' | 'login_2fa' | 'password_reset' | ''>('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [resetNewPassword, setResetNewPassword] = useState('');

  // Signed-in 2F-Verify state & suggestion prompt
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [twoFactorGlobalRequired, setTwoFactorGlobalRequired] = useState(false);
  const [show2FASuggestionBanner, setShow2FASuggestionBanner] = useState(false);
  const [isUpdating2FA, setIsUpdating2FA] = useState(false);
  const [enable2FAOtpOpen, setEnable2FAOtpOpen] = useState(false);
  const [enable2FAChallengeToken, setEnable2FAChallengeToken] = useState('');
  const [enable2FAOtpCode, setEnable2FAOtpCode] = useState('');
  const [twoFactorOtpCooldownSec, setTwoFactorOtpCooldownSec] = useState(0);
  const [disable2FAOtpOpen, setDisable2FAOtpOpen] = useState(false);
  const [disable2FAChallengeToken, setDisable2FAChallengeToken] = useState('');
  const [disable2FAOtpCode, setDisable2FAOtpCode] = useState('');

  // Password recovery / change password states
  const tokenHashParam = searchParams.get('token_hash');
  const typeParam = searchParams.get('type');
  const modeParam = searchParams.get('mode');
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;

  const [verifyingToken, setVerifyingToken] = useState(
    Boolean(tokenHashParam && typeParam === 'recovery')
  );
  const [recoveryVerifyError, setRecoveryVerifyError] = useState('');
  const [recoverySessionActive, setRecoverySessionActive] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Profile password change states
  const [profileNewPassword, setProfileNewPassword] = useState('');
  const [profileConfirmPassword, setProfileConfirmPassword] = useState('');
  const [isProfilePasswordSaving, setIsProfilePasswordSaving] = useState(false);
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);
  const [profileResetMsg, setProfileResetMsg] = useState('');

  // Profile edit
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');

  // Address modal form
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [newAddrName, setNewAddrName] = useState('');
  const [newAddrPhone, setNewAddrPhone] = useState('');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('');
  const [newAddrState, setNewAddrState] = useState('Maharashtra');
  const [newAddrPincode, setNewAddrPincode] = useState('');
  const [newAddrLandmark, setNewAddrLandmark] = useState('');
  const [newAddrType, setNewAddrType] = useState<'home' | 'work'>('home');

  // Tracking, Cashfree retry, Return request & Return dispatch modals
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);
  const [returnReasonInput, setReturnReasonInput] = useState('');
  const [returnHasDamage, setReturnHasDamage] = useState(false);
  const [returnPhotosInput, setReturnPhotosInput] = useState<string[]>([]);
  const [isUploadingReturnPhoto, setIsUploadingReturnPhoto] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

  const [dispatchModalOrder, setDispatchModalOrder] = useState<Order | null>(null);
  const [dispatchMode, setDispatchMode] = useState<'courier' | 'self_dropoff'>('courier');
  const [dispatchCourierName, setDispatchCourierName] = useState('');
  const [dispatchTrackingNumber, setDispatchTrackingNumber] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [isSubmittingDispatch, setIsSubmittingDispatch] = useState(false);

  const [retryingPaymentOrderId, setRetryingPaymentOrderId] = useState<string | null>(null);
  const verifiedReturnOrderRef = React.useRef<string | null>(null);

  const returnOrderIdParam = searchParams.get('order');
  const cfOrderIdParam = searchParams.get('cf_order_id');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['profile', 'orders', 'wishlist', 'addresses'].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }
  }, [searchParams]);

  // Verify Cashfree payment automatically if returning from hosted/redirect flow
  useEffect(() => {
    if (!authReady || !user || !returnOrderIdParam) return;
    if (verifiedReturnOrderRef.current === returnOrderIdParam) return;
    verifiedReturnOrderRef.current = returnOrderIdParam;

    apiRequest<{ verified?: boolean; status?: string }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'cashfree',
        orderId: returnOrderIdParam,
        gatewayOrderId: cfOrderIdParam || undefined,
      }),
    })
      .then((res) => {
        if (res.ok && res.data.verified) {
          showToast('Cashfree payment verified and order confirmed!', 'success');
        }
        refreshMyOrders();
      })
      .catch(() => {});
  }, [authReady, user, returnOrderIdParam, cfOrderIdParam, refreshMyOrders, showToast]);

  const handleRetryCashfreePayment = async (order: Order) => {
    if (retryingPaymentOrderId) return;
    setRetryingPaymentOrderId(order.id);
    try {
      const gwRes = await apiRequest<{
        ok: boolean;
        active: boolean;
        gatewayOrderId?: string;
        paymentSessionId?: string;
        checkoutPayload?: { environment?: string; alreadyPaid?: boolean };
        error?: string;
      }>('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'cashfree',
          orderId: order.id,
          returnUrl: `${window.location.origin}/account?order=${encodeURIComponent(order.id)}&cf_order_id={order_id}`,
        }),
      });

      if (gwRes.ok && gwRes.data.checkoutPayload?.alreadyPaid) {
        const verifyAlready = await apiRequest<{ verified?: boolean }>('/api/payments/verify', {
          method: 'POST',
          body: JSON.stringify({
            provider: 'cashfree',
            orderId: order.id,
            gatewayOrderId: gwRes.data.gatewayOrderId,
          }),
        });
        if (verifyAlready.ok && verifyAlready.data.verified) {
          showToast(`Payment verified for Order #${order.orderNumber}!`, 'success');
          await refreshMyOrders();
          return;
        }
      }

      if (!gwRes.ok || !gwRes.data.active || !gwRes.data.paymentSessionId || !gwRes.data.gatewayOrderId) {
        showToast(gwRes.data.error || 'Cashfree gateway unavailable right now.', 'error');
        return;
      }

      const cfResult = await openCashfreeModalCheckout({
        paymentSessionId: gwRes.data.paymentSessionId,
        environment: gwRes.data.checkoutPayload?.environment,
      });

      if (cfResult?.error) {
        showToast(cfResult.error.message || 'Payment window closed before completion.', 'info');
      }

      const verifyRes = await apiRequest<{ verified?: boolean; error?: string }>('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          provider: 'cashfree',
          orderId: order.id,
          gatewayOrderId: gwRes.data.gatewayOrderId,
        }),
      });

      if (verifyRes.ok && verifyRes.data.verified) {
        showToast(`Payment verified for Order #${order.orderNumber}!`, 'success');
      } else {
        showToast(verifyRes.data.error || 'Payment not confirmed yet.', 'info');
      }
      await refreshMyOrders();
    } finally {
      setRetryingPaymentOrderId(null);
    }
  };

  const handleUploadReturnPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 4 - returnPhotosInput.length);
    const batch = files.slice(0, remainingSlots);
    if (batch.length === 0) {
      showToast('Maximum 4 photos per return request.', 'info');
      return;
    }

    setIsUploadingReturnPhoto(true);
    try {
      let token = '';
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        token = data?.session?.access_token || '';
      }

      const uploadedUrls: string[] = [];
      for (const file of batch) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/orders/return-photo', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          showToast(data.error || `Failed uploading ${file.name}`, 'error');
        } else {
          uploadedUrls.push(String(data.url));
        }
      }

      if (uploadedUrls.length > 0) {
        setReturnPhotosInput((prev) => [...prev, ...uploadedUrls]);
        showToast(`Uploaded ${uploadedUrls.length} photo(s)`, 'success');
      }
    } finally {
      setIsUploadingReturnPhoto(false);
    }
  };

  const handleSubmitReturnRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalOrder || isSubmittingReturn) return;
    if (returnReasonInput.trim().length < 5) {
      showToast('Please describe the return reason (minimum 5 characters).', 'error');
      return;
    }
    if (returnHasDamage && returnPhotosInput.length === 0) {
      showToast('Please upload at least 1 photo of the damaged/defective product.', 'error');
      return;
    }

    setIsSubmittingReturn(true);
    try {
      const res = await apiRequest<{ ok?: boolean; message?: string; error?: string }>(
        '/api/orders/return-request',
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: returnModalOrder.id,
            reason: returnReasonInput.trim(),
            hasDamage: returnHasDamage,
            photos: returnPhotosInput,
          }),
        }
      );

      if (!res.ok || !res.data.ok) {
        showToast(res.data.error || 'Could not submit return request.', 'error');
        return;
      }

      showToast(res.data.message || 'Return request submitted!', 'success');
      setReturnModalOrder(null);
      setReturnReasonInput('');
      setReturnHasDamage(false);
      setReturnPhotosInput([]);
      await refreshMyOrders();
    } finally {
      setIsSubmittingReturn(false);
    }
  };

  const handleOpenDispatchModal = (order: Order) => {
    setDispatchModalOrder(order);
    setDispatchMode(order.returnDeliveryMode === 'self_dropoff' ? 'self_dropoff' : 'courier');
    setDispatchCourierName(
      order.returnCourierName && order.returnCourierName !== 'Customer Self Store Drop-off'
        ? order.returnCourierName
        : ''
    );
    setDispatchTrackingNumber(order.returnTrackingNumber || '');
    setDispatchNotes(order.returnCourierNotes || '');
  };

  const handleSubmitReturnDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchModalOrder || isSubmittingDispatch) return;

    if (
      dispatchMode === 'courier' &&
      (dispatchCourierName.trim().length < 2 || dispatchTrackingNumber.trim().length < 3)
    ) {
      showToast('Enter courier company name and tracking/AWB number.', 'error');
      return;
    }

    setIsSubmittingDispatch(true);
    try {
      const res = await apiRequest<{ ok?: boolean; message?: string; error?: string }>(
        '/api/orders/return-dispatch',
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: dispatchModalOrder.id,
            deliveryMode: dispatchMode,
            courierName: dispatchCourierName.trim(),
            trackingNumber: dispatchTrackingNumber.trim(),
            courierNotes: dispatchNotes.trim(),
          }),
        }
      );

      if (!res.ok || !res.data.ok) {
        showToast(res.data.error || 'Could not save return dispatch details.', 'error');
        return;
      }

      showToast(res.data.message || 'Return dispatch details saved!', 'success');
      setDispatchModalOrder(null);
      await refreshMyOrders();
    } finally {
      setIsSubmittingDispatch(false);
    }
  };

  // Verify custom-domain recovery token_hash links (?token_hash=...&type=recovery)
  useEffect(() => {
    if (!tokenHashParam || typeParam !== 'recovery') return;
    if (!supabase) {
      setVerifyingToken(false);
      setRecoveryVerifyError('Authentication is not configured.');
      return;
    }
    if (attemptedTokenHashes.has(tokenHashParam)) return;
    attemptedTokenHashes.add(tokenHashParam);

    setVerifyingToken(true);
    setRecoveryVerifyError('');
    supabase.auth
      .verifyOtp({ token_hash: tokenHashParam, type: 'recovery' })
      .then(({ error }) => {
        if (error) {
          setRecoveryVerifyError(error.message || 'Invalid or expired password reset link.');
        } else {
          setRecoverySessionActive(true);
        }
      })
      .finally(() => {
        setVerifyingToken(false);
      });
  }, [tokenHashParam, typeParam]);

  // Redirect back to requested destination after sign-in (when not resetting password)
  const inRecoveryFlow =
    isPasswordRecovery || recoverySessionActive || (Boolean(user) && modeParam === 'reset-password');

  useEffect(() => {
    if (!authReady || !user || inRecoveryFlow || verifyingToken) return;
    let target = safeRedirect;
    if (!target && typeof window !== 'undefined') {
      try {
        const storedRedirect = sessionStorage.getItem('b2b_mens_wear_post_auth_redirect');
        if (storedRedirect && storedRedirect.startsWith('/') && !storedRedirect.startsWith('//')) {
          target = storedRedirect;
          sessionStorage.removeItem('b2b_mens_wear_post_auth_redirect');
        }
      } catch (e) {}
    }
    if (target) {
      router.replace(target);
    }
  }, [authReady, user, inRecoveryFlow, verifyingToken, safeRedirect, router]);

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      setEditPhone(user.phone);
      apiRequest<{
        ok?: boolean;
        twoFactorEnabled?: boolean;
        globalRequired?: boolean;
        shouldSuggestPrompt?: boolean;
      }>('/api/auth/2fa')
        .then((res) => {
          if (res.ok && res.data?.ok) {
            setTwoFactorEnabled(Boolean(res.data.twoFactorEnabled));
            setTwoFactorGlobalRequired(Boolean(res.data.globalRequired));
            setShow2FASuggestionBanner(Boolean(res.data.shouldSuggestPrompt));
          }
        })
        .catch(() => {});
    } else {
      setTwoFactorEnabled(false);
      setTwoFactorGlobalRequired(false);
      setShow2FASuggestionBanner(false);
      setEnable2FAOtpOpen(false);
      setEnable2FAChallengeToken('');
      setEnable2FAOtpCode('');
      setDisable2FAOtpOpen(false);
      setDisable2FAChallengeToken('');
      setDisable2FAOtpCode('');
    }
  }, [user]);

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const t = setTimeout(() => setOtpCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldownSec]);

  useEffect(() => {
    if (twoFactorOtpCooldownSec <= 0) return;
    const t = setTimeout(() => setTwoFactorOtpCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [twoFactorOtpCooldownSec]);

  const resetOtpFlowState = () => {
    setOtpChallengeToken('');
    setOtpPurpose('');
    setOtpCodeInput('');
    setResetNewPassword('');
  };

  const handleStartEnable2FA = async () => {
    if (isUpdating2FA || !user?.email) return;
    setIsUpdating2FA(true);
    try {
      const res = await apiRequest<{
        ok?: boolean;
        challengeToken?: string;
        cooldownSeconds?: number;
        message?: string;
        error?: string;
      }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'enable_2fa', email: user.email }),
      });
      if (res.ok && res.data?.challengeToken) {
        setEnable2FAChallengeToken(res.data.challengeToken);
        setEnable2FAOtpCode('');
        setEnable2FAOtpOpen(true);
        setTwoFactorOtpCooldownSec(Number(res.data.cooldownSeconds || 45));
        showToast(res.data.message || `6-digit confirmation OTP sent to ${user.email}.`, 'success');
      } else {
        if (res.data?.cooldownSeconds) {
          setTwoFactorOtpCooldownSec(Number(res.data.cooldownSeconds));
        }
        showToast(res.data?.error || 'Could not send 2F-Verify activation OTP.', 'error');
      }
    } finally {
      setIsUpdating2FA(false);
    }
  };

  const handleConfirmEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdating2FA) return;
    setIsUpdating2FA(true);
    try {
      const res = await apiRequest<{ ok?: boolean; message?: string; error?: string }>('/api/auth/2fa', {
        method: 'POST',
        body: JSON.stringify({
          action: 'enable',
          otp: enable2FAOtpCode.trim(),
          challengeToken: enable2FAChallengeToken,
        }),
      });
      if (res.ok && res.data?.ok) {
        setTwoFactorEnabled(true);
        setShow2FASuggestionBanner(false);
        setEnable2FAOtpOpen(false);
        setEnable2FAChallengeToken('');
        setEnable2FAOtpCode('');
        showToast(res.data.message || '2F-Verify turned ON!', 'success');
      } else {
        showToast(res.data?.error || 'Invalid or expired OTP code.', 'error');
      }
    } finally {
      setIsUpdating2FA(false);
    }
  };

  const handleDismiss2FASuggestion = async () => {
    setShow2FASuggestionBanner(false);
    setEnable2FAOtpOpen(false);
    await apiRequest('/api/auth/2fa', {
      method: 'POST',
      body: JSON.stringify({ action: 'dismiss_prompt' }),
    }).catch(() => {});
  };

  const handleStartDisable2FA = async () => {
    if (isUpdating2FA || !user?.email) return;
    setIsUpdating2FA(true);
    try {
      const res = await apiRequest<{
        ok?: boolean;
        challengeToken?: string;
        cooldownSeconds?: number;
        message?: string;
        error?: string;
      }>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'disable_2fa', email: user.email }),
      });
      if (res.ok && res.data?.challengeToken) {
        setDisable2FAChallengeToken(res.data.challengeToken);
        setDisable2FAOtpCode('');
        setDisable2FAOtpOpen(true);
        setTwoFactorOtpCooldownSec(Number(res.data.cooldownSeconds || 45));
        showToast(res.data.message || 'Verification OTP sent to your email.', 'success');
      } else {
        if (res.data?.cooldownSeconds) {
          setTwoFactorOtpCooldownSec(Number(res.data.cooldownSeconds));
        }
        showToast(res.data?.error || 'Could not send confirmation OTP.', 'error');
      }
    } finally {
      setIsUpdating2FA(false);
    }
  };

  const handleConfirmDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdating2FA) return;
    setIsUpdating2FA(true);
    try {
      const res = await apiRequest<{ ok?: boolean; message?: string; error?: string }>('/api/auth/2fa', {
        method: 'POST',
        body: JSON.stringify({
          action: 'disable',
          otp: disable2FAOtpCode,
          challengeToken: disable2FAChallengeToken,
        }),
      });
      if (res.ok && res.data?.ok) {
        setTwoFactorEnabled(false);
        setDisable2FAOtpOpen(false);
        setDisable2FAOtpCode('');
        showToast(res.data.message || '2F-Verify turned off.', 'info');
      } else {
        showToast(res.data?.error || 'Invalid OTP code.', 'error');
      }
    } finally {
      setIsUpdating2FA(false);
    }
  };

  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  const handleRequestOtp = async (purpose: 'signup' | 'login_otp' | 'password_reset') => {
    const cleanEmail = authEmail.trim();
    if (!cleanEmail) {
      showToast('Please enter your email address first.', 'error');
      return;
    }
    setIsAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose,
          email: cleanEmail,
          name: authName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        if (data?.cooldownSeconds) setOtpCooldownSec(Number(data.cooldownSeconds));
        showToast(data?.error || 'Could not send Email OTP.', 'error');
        return;
      }
      setOtpChallengeToken(String(data.challengeToken || ''));
      setOtpPurpose(purpose);
      setOtpCodeInput('');
      setOtpCooldownSec(Number(data.cooldownSeconds || 45));
      showToast(data.message || `6-digit OTP sent to ${cleanEmail}`, 'success');
    } catch {
      showToast('Network error sending verification OTP.', 'error');
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail || isAuthSubmitting) return;
    setIsAuthSubmitting(true);
    setResetEmailSentMessage('');
    try {
      // Case 1: Reset Password via Email OTP
      if (authMode === 'forgot') {
        if (!otpChallengeToken || otpPurpose !== 'password_reset') {
          setIsAuthSubmitting(false);
          await handleRequestOtp('password_reset');
          return;
        }
        const res = await fetch('/api/auth/otp/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: authEmail.trim(),
            otp: otpCodeInput.trim(),
            challengeToken: otpChallengeToken,
            newPassword: resetNewPassword,
          }),
        });
        const data = await res.json();
        if (res.ok && data?.ok) {
          showToast(data.message, 'success');
          resetOtpFlowState();
          setAuthMode('login');
        } else {
          showToast(data?.error || 'Could not reset password.', 'error');
        }
        return;
      }

      // Case 2: Account Creation with Mandatory Email OTP Verification
      if (authMode === 'register') {
        if (!otpChallengeToken || otpPurpose !== 'signup') {
          if (authPassword.length < 6) {
            showToast('Password must be at least 6 characters long.', 'error');
            return;
          }
          setIsAuthSubmitting(false);
          await handleRequestOtp('signup');
          return;
        }

        const res = await fetch('/api/auth/signup-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: authEmail.trim(),
            password: authPassword,
            name: authName.trim(),
            phone: authPhone.trim(),
            otp: otpCodeInput.trim(),
            challengeToken: otpChallengeToken,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          showToast(data?.error || 'OTP verification failed.', 'error');
          return;
        }
        resetOtpFlowState();
        setAuthPassword('');
        if (data.session) {
          await completeAuthSession(data.session);
          setShow2FASuggestionBanner(true);
        } else {
          setAuthMode('login');
        }
        showToast(data.message || 'Account created & email verified!', 'success');
        return;
      }

      // Case 3A: Completing 2F-Verify Email OTP verification after Password login
      if (otpPurpose === 'login_2fa' && otpChallengeToken) {
        const res = await fetch('/api/auth/otp/verify-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: authEmail.trim(),
            otp: otpCodeInput.trim(),
            challengeToken: otpChallengeToken,
            purpose: 'login_2fa',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data?.session) {
          showToast(data?.error || 'Invalid or expired OTP code.', 'error');
          return;
        }
        resetOtpFlowState();
        setAuthPassword('');
        await completeAuthSession(data.session);
        if (data.suggest2FA) setShow2FASuggestionBanner(true);
        showToast(data.message || 'Signed in securely!', 'success');
        return;
      }

      // Case 3B: Password Login (automatically detects if 2F-Verify is enabled in user profile or globally)
      const res = await login(authEmail, authPassword);
      if (res.success && res.requires2FA && res.challengeToken) {
        setOtpPurpose('login_2fa');
        setOtpChallengeToken(res.challengeToken);
        setOtpCodeInput('');
        setOtpCooldownSec(45);
        showToast(res.message, 'info');
      } else if (res.success) {
        showToast(res.message, 'success');
        setAuthPassword('');
        if (res.suggest2FA) setShow2FASuggestionBanner(true);
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleRecoveryPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setIsUpdatingPassword(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.success) {
        showToast(res.message, 'success');
        setNewPassword('');
        setConfirmNewPassword('');
        setRecoverySessionActive(false);
        clearPasswordRecovery();
        router.replace(safeRedirect || '/account');
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleProfilePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileNewPassword !== profileConfirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    setIsProfilePasswordSaving(true);
    try {
      const res = await updatePassword(profileNewPassword);
      if (res.success) {
        showToast(res.message, 'success');
        setProfileNewPassword('');
        setProfileConfirmPassword('');
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setIsProfilePasswordSaving(false);
    }
  };

  const handleProfileSendResetEmail = async () => {
    if (!user?.email || isSendingResetEmail) return;
    setIsSendingResetEmail(true);
    setProfileResetMsg('');
    try {
      const res = await sendPasswordResetEmail(user.email);
      if (res.success) {
        setProfileResetMsg(res.message);
        showToast(res.message, 'success');
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setIsSendingResetEmail(false);
    }
  };

  const handleOAuthLogin = async (provider: 'google') => {
    const res = await loginWithOAuth(provider, safeRedirect || undefined);
    if (!res.success) showToast(res.message, 'error');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name: editName, phone: editPhone });
  };

  const handleCreateAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddrName || !newAddrStreet || !newAddrCity || !newAddrPincode) {
      showToast('Please fill out required address fields', 'error');
      return;
    }
    addAddress({
      name: newAddrName,
      phone: newAddrPhone,
      street: newAddrStreet,
      city: newAddrCity,
      state: newAddrState,
      pincode: newAddrPincode,
      landmark: newAddrLandmark,
      type: newAddrType,
      isDefault: user?.addresses.length === 0,
    });
    setIsAddressModalOpen(false);
    setNewAddrName('');
    setNewAddrPhone('');
    setNewAddrStreet('');
    setNewAddrCity('');
    setNewAddrPincode('');
    setNewAddrLandmark('');
  };

  if (verifyingToken) {
    return (
      <div className="bg-neutral-50 min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-red mb-3" />
        <h2 className="text-lg font-black uppercase tracking-tight text-brand-black">
          Verifying Password Reset Link
        </h2>
        <p className="text-xs text-neutral-500 mt-1">Please wait a moment while we verify your email link.</p>
      </div>
    );
  }

  if (recoveryVerifyError) {
    return (
      <div className="bg-neutral-50 min-h-[70vh] py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md mx-auto bg-white p-8 border border-neutral-300 shadow-xl text-center">
          <div className="w-12 h-12 bg-red-50 text-brand-red rounded-full flex items-center justify-center mx-auto mb-4">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black uppercase tracking-tight text-brand-black mb-2">
            Reset Link Invalid or Expired
          </h1>
          <p className="text-xs text-neutral-600 mb-6">{recoveryVerifyError}</p>
          <button
            onClick={() => {
              setRecoveryVerifyError('');
              setAuthMode('forgot');
              router.replace('/account');
            }}
            className="w-full btn-red py-3 text-xs uppercase font-bold tracking-wider"
          >
            Request a New Password Reset Email
          </button>
        </div>
      </div>
    );
  }

  if (inRecoveryFlow) {
    return (
      <div className="bg-neutral-50 min-h-screen py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md mx-auto bg-white p-8 border border-neutral-300 shadow-xl">
          <div className="text-center mb-6">
            <div className="w-12 h-12 bg-brand-black text-white rounded-full flex items-center justify-center mx-auto mb-3">
              <KeyRound className="w-5 h-5 text-brand-red" />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              EMAIL VERIFIED RECOVERY
            </span>
            <h1 className="text-2xl font-black uppercase tracking-tight text-brand-black">
              Set New Password
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              Enter your new password below for {user?.email || 'your account'}.
            </p>
          </div>

          <form onSubmit={handleRecoveryPasswordSubmit} className="space-y-4 text-xs">
            <div>
              <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
              />
            </div>

            <div>
              <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
              />
            </div>

            <button
              type="submit"
              disabled={isUpdatingPassword}
              className="w-full btn-red py-3.5 uppercase font-bold tracking-wider disabled:opacity-50"
            >
              {isUpdatingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // If user is not logged in, show elegant login/register/forgot view
  if (!user) {
    return (
      <div className="bg-neutral-50 min-h-screen py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md mx-auto bg-white p-8 border border-neutral-300 shadow-xl">
          {safeRedirect && (
            <div className="mb-5 p-3 bg-red-50 border border-red-200 text-xs text-brand-black font-medium">
              Please sign in or register to add items to your cart and complete your purchase.
            </div>
          )}

          <div className="text-center mb-6">
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block mb-1">
              B2B PRIVILEGE CLIENTELE
            </span>
            <h1 className="text-2xl font-black uppercase tracking-tight text-brand-black">
              {authMode === 'login'
                ? 'Gentleman Login'
                : authMode === 'register'
                ? 'Register Account'
                : 'Reset Password'}
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              {authMode === 'login'
                ? 'Sign in with your email and password. If 2F-Verify is turned on in your profile, an email OTP step will appear automatically.'
                : authMode === 'register'
                ? 'Create your account with Email OTP verification to shop, track orders, and unlock expedited checkouts.'
                : 'Enter your registered email address and we will send a 6-digit password reset OTP.'}
            </p>
          </div>

          {authMode !== 'forgot' && (
            <div className="flex border-b border-neutral-200 mb-6 text-xs font-bold uppercase">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setResetEmailSentMessage('');
                  resetOtpFlowState();
                }}
                className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                  authMode === 'login' ? 'border-brand-red text-brand-red' : 'border-transparent text-neutral-400 hover:text-black'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setResetEmailSentMessage('');
                  resetOtpFlowState();
                }}
                className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                  authMode === 'register' ? 'border-brand-red text-brand-red' : 'border-transparent text-neutral-400 hover:text-black'
                }`}
              >
                Register
              </button>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4 text-xs">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(otpChallengeToken && otpPurpose === 'signup')}
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Rohit Sharma"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    disabled={Boolean(otpChallengeToken && otpPurpose === 'signup')}
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black disabled:opacity-60"
                  />
                </div>
              </>
            )}

            <div>
              <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Email Address</label>
              <input
                type="email"
                required
                disabled={Boolean(otpChallengeToken)}
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="client@b2bmenswear.com"
                className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black disabled:opacity-60"
              />
            </div>

            {((authMode === 'login' && !(otpChallengeToken && otpPurpose === 'login_2fa')) ||
              authMode === 'register') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold uppercase tracking-wider text-brand-black">Password</label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot');
                        setResetEmailSentMessage('');
                        resetOtpFlowState();
                      }}
                      className="text-[11px] font-bold text-brand-red hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  disabled={Boolean(otpChallengeToken && otpPurpose === 'signup')}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black disabled:opacity-60"
                />
              </div>
            )}

            {otpChallengeToken && otpPurpose && (
              <div className="p-4 bg-amber-50 border border-amber-300 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 block">
                      {otpPurpose === 'login_2fa'
                        ? '2F-VERIFY SECURITY STEP'
                        : otpPurpose === 'signup'
                        ? 'EMAIL VERIFICATION OTP'
                        : otpPurpose === 'password_reset'
                        ? 'PASSWORD RESET OTP'
                        : 'LOGIN OTP SENT'}
                    </span>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Enter the 6-digit code sent via Resend to <strong>{authEmail}</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetOtpFlowState}
                    className="text-[10px] font-bold uppercase text-neutral-600 hover:text-brand-black underline shrink-0"
                  >
                    Edit Details
                  </button>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otpCodeInput}
                  onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP (e.g. 482910)"
                  className="w-full border border-amber-400 bg-white p-2.5 font-mono text-base tracking-[0.35em] text-center font-bold focus:outline-none focus:border-brand-black"
                />

                {otpPurpose === 'password_reset' && (
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full border border-neutral-300 bg-white p-2.5 focus:outline-none focus:border-brand-black"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-neutral-600">Valid for 10 minutes</span>
                  {otpPurpose !== 'login_2fa' ? (
                    <button
                      type="button"
                      disabled={otpCooldownSec > 0 || isAuthSubmitting}
                      onClick={() => handleRequestOtp(otpPurpose)}
                      className="font-bold text-brand-red hover:underline disabled:text-neutral-400"
                    >
                      {otpCooldownSec > 0 ? `Resend in ${otpCooldownSec}s` : 'Resend OTP'}
                    </button>
                  ) : (
                    <span className="text-neutral-600">Check inbox / spam</span>
                  )}
                </div>
              </div>
            )}

            {authMode === 'forgot' && resetEmailSentMessage && (
              <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                <span>{resetEmailSentMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isAuthSubmitting}
              className="w-full btn-red py-3.5 uppercase font-bold tracking-wider mt-4 disabled:opacity-50"
            >
              {isAuthSubmitting
                ? 'Please wait...'
                : authMode === 'register'
                ? otpChallengeToken && otpPurpose === 'signup'
                  ? 'Verify Email OTP & Create Account'
                  : 'Send Email Verification OTP'
                : authMode === 'forgot'
                ? otpChallengeToken && otpPurpose === 'password_reset'
                  ? 'Verify OTP & Reset Password'
                  : 'Send Reset OTP via Email'
                : otpChallengeToken && otpPurpose === 'login_2fa'
                ? 'Verify 2F-Verify Code & Sign In'
                : 'Sign In to Account'}
            </button>

            {authMode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setResetEmailSentMessage('');
                  resetOtpFlowState();
                }}
                className="w-full text-center text-xs font-bold uppercase tracking-wider text-neutral-600 hover:text-brand-black pt-2"
              >
                &larr; Back to Sign In
              </button>
            )}

            {/* OAuth Providers (enable Google in Supabase Dashboard → Authentication → Providers) */}
            {authMode !== 'forgot' && (
              <div className="pt-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex-1 h-px bg-neutral-200" />
                  <span className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider">Or continue with</span>
                  <div className="flex-1 h-px bg-neutral-200" />
                </div>
                <button
                  type="button"
                  onClick={() => handleOAuthLogin('google')}
                  className="w-full border border-neutral-300 py-2.5 text-[11px] font-bold uppercase tracking-wider hover:border-brand-black transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                  Google
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // Wishlist products
  const wishlistProducts = products.filter((p) => wishlist.includes(p.id));

  // Orders already scoped securely by authenticated user on the server
  const userOrders = orders;

  const ORDER_STATUS_FLOW = ['Processing', 'Confirmed', 'Shipped', 'Out for Delivery', 'Delivered'];
  const getStatusStepIndex = (status: Order['orderStatus']) => {
    if (status === 'Pending Payment') return -1;
    if (status === 'Ready for Pickup') return 2;
    return ORDER_STATUS_FLOW.indexOf(status);
  };

  const handleCopyTracking = (tracking: string) => {
    if (!tracking || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(tracking);
    showToast('Tracking number copied to clipboard', 'success');
  };

  return (
    <div className="bg-neutral-50 min-h-screen py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* User Header Greeting */}
        <div className="bg-neutral-900 text-white p-6 sm:p-8 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-brand-red text-white flex items-center justify-center font-bold text-xl uppercase font-display border border-white/20">
              {user.name.charAt(0)}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-red block">
                VIP GENTLEMAN ACCOUNT
              </span>
              <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
                {user.name}
              </h1>
              <p className="text-xs text-neutral-400 mt-0.5">{user.email} • {user.phone}</p>
            </div>
          </div>

          <button
            onClick={logout}
            className="self-start sm:self-center flex items-center gap-1.5 text-xs text-neutral-400 hover:text-brand-red transition-colors font-bold uppercase tracking-wider"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* 2F-Verify Security Suggestion Banner (asks users to turn ON 2F-Verify before mandatory rollout) */}
        {show2FASuggestionBanner && !twoFactorEnabled && !twoFactorGlobalRequired && (
          <div className="mb-8 p-4 sm:p-5 bg-amber-50 border-2 border-amber-300 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-200 px-2 py-0.5 inline-block mb-1">
                    Recommended Account Security
                  </span>
                  <h2 className="text-sm font-black uppercase text-brand-black">
                    Turn On 2F-Verify (Email OTP) for Your Account
                  </h2>
                  <p className="text-neutral-700 mt-1">
                    Protect your orders, refunds, and personal details. With <strong>2F-Verify</strong> enabled, we send a 6-digit OTP code to{' '}
                    <strong>{user.email}</strong> on every password login. Enable it early before 2F-Verify becomes required for all users.
                  </p>
                </div>
              </div>
              {!enable2FAOtpOpen && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isUpdating2FA}
                    onClick={handleStartEnable2FA}
                    className="btn-red py-2.5 px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                  >
                    {isUpdating2FA ? 'Sending OTP...' : 'Turn On 2F-Verify Now'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss2FASuggestion}
                    className="border border-neutral-300 bg-white hover:border-brand-black py-2.5 px-3 text-xs font-bold uppercase text-neutral-600"
                  >
                    Maybe Later
                  </button>
                </div>
              )}
            </div>

            {enable2FAOtpOpen && (
              <form
                onSubmit={handleConfirmEnable2FA}
                className="p-3 sm:p-4 bg-white border border-amber-300 flex flex-col sm:flex-row sm:items-center gap-3 text-xs"
              >
                <div className="flex-1">
                  <p className="font-bold text-brand-black mb-1">
                    Enter the 6-digit Email OTP sent to {user.email} to turn ON 2F-Verify:
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={enable2FAOtpCode}
                    onChange={(e) => setEnable2FAOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="w-full sm:max-w-xs border border-neutral-300 bg-neutral-50 p-2 font-mono text-sm tracking-[0.3em] font-bold"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={isUpdating2FA}
                    className="btn-red py-2 px-4 text-[11px] font-bold uppercase disabled:opacity-50"
                  >
                    {isUpdating2FA ? 'Verifying...' : 'Confirm & Turn On'}
                  </button>
                  <button
                    type="button"
                    disabled={twoFactorOtpCooldownSec > 0 || isUpdating2FA}
                    onClick={handleStartEnable2FA}
                    className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase disabled:opacity-50"
                  >
                    {twoFactorOtpCooldownSec > 0 ? `Resend (${twoFactorOtpCooldownSec}s)` : 'Resend OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEnable2FAOtpOpen(false);
                      setEnable2FAOtpCode('');
                    }}
                    className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase text-neutral-600"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Tab Navigation & Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Tab Menu (3 cols) */}
          <aside className="lg:col-span-3">
            <div className="bg-white border border-neutral-200 divide-y divide-neutral-100 text-xs font-bold uppercase tracking-wider">
              <button
                onClick={() => setActiveTab('orders')}
                className={`w-full p-4 flex items-center justify-between transition-colors ${
                  activeTab === 'orders' ? 'bg-brand-black text-white' : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Package className="w-4 h-4" />
                  <span>My Orders ({orders.length})</span>
                </div>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => setActiveTab('wishlist')}
                className={`w-full p-4 flex items-center justify-between transition-colors ${
                  activeTab === 'wishlist' ? 'bg-brand-black text-white' : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Heart className="w-4 h-4" />
                  <span>Wishlist ({wishlist.length})</span>
                </div>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => setActiveTab('addresses')}
                className={`w-full p-4 flex items-center justify-between transition-colors ${
                  activeTab === 'addresses' ? 'bg-brand-black text-white' : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4" />
                  <span>Saved Addresses ({user.addresses.length})</span>
                </div>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => setActiveTab('profile')}
                className={`w-full p-4 flex items-center justify-between transition-colors ${
                  activeTab === 'profile' ? 'bg-brand-black text-white' : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <User className="w-4 h-4" />
                  <span>Profile Settings</span>
                </div>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </aside>

          {/* Right Main Content (9 cols) */}
          <main className="lg:col-span-9 bg-white border border-neutral-200 p-6 sm:p-8">
            
            {/* TAB 1: ORDERS */}
            {activeTab === 'orders' && (
              <div>
                <div className="flex justify-between items-center mb-6 pb-4 border-b border-neutral-200">
                  <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
                    Your Order History ({userOrders.length})
                  </h2>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => refreshMyOrders()}
                      className="text-xs font-bold uppercase text-neutral-500 hover:text-brand-black"
                    >
                      Refresh
                    </button>
                    <Link href="/shop" className="text-xs font-bold uppercase text-brand-red hover:underline">
                      New Purchase &rarr;
                    </Link>
                  </div>
                </div>

                {userOrders.length === 0 ? (
                  <div className="text-center py-12 text-neutral-400">
                    <Package className="w-12 h-12 mx-auto mb-3 text-neutral-300" />
                    <p className="text-xs">No orders placed yet.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {userOrders.map((order) => {
                      const trackNo = order.shipment?.trackingNumber || order.trackingNumber;
                      const shipStatus = order.shipment?.shipmentStatus || 'Not Booked';
                      const providerName =
                        order.shipment?.providerName || order.deliveryMethodName || 'Courier';
                      const trackLinks = buildSafeTrackingLink({
                        trackingNumber: trackNo,
                        explicitTrackingUrl: order.shipment?.trackingUrl,
                        providerCode: order.shipment?.providerCode || order.deliveryMethodCode,
                        providers: deliveryProviders,
                      });

                      return (
                        <div key={order.id} className="border border-neutral-200 overflow-hidden shadow-sm">
                          {/* Order Header Bar */}
                          <div className="bg-neutral-50 p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-4 text-xs">
                            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Order Placed</span>
                                <span className="font-semibold text-brand-black">
                                  {new Date(order.createdAt).toLocaleDateString('en-IN', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  })}
                                </span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Order ID</span>
                                <span className="font-mono font-bold text-brand-black">{order.orderNumber}</span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Total Amount</span>
                                <span className="font-bold text-brand-red">{formatPrice(order.total)}</span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Payment Status</span>
                                {(() => {
                                  const badge = getAutoPaymentBadge(order);
                                  return (
                                    <div>
                                      <span
                                        className={`font-bold uppercase ${
                                          badge.tone === 'green'
                                            ? 'text-green-700'
                                            : badge.tone === 'purple'
                                            ? 'text-purple-700'
                                            : badge.tone === 'red'
                                            ? 'text-red-600'
                                            : 'text-amber-700'
                                        }`}
                                      >
                                        {badge.badgeText}
                                      </span>
                                      {badge.sublabel && (
                                        <span className="block text-[10px] text-neutral-500 font-medium">
                                          {badge.sublabel}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2.5 py-1 text-[10px] uppercase font-bold tracking-wider ${
                                  order.orderStatus === 'Delivered'
                                    ? 'bg-green-100 text-green-800'
                                    : order.orderStatus === 'Shipped' || order.orderStatus === 'Out for Delivery'
                                    ? 'bg-blue-100 text-blue-800'
                                    : order.orderStatus === 'Cancelled' || order.orderStatus === 'Returned'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {order.orderStatus}
                              </span>

                              {trackNo && trackLinks.directTrackingUrl ? (
                                <a
                                  href={trackLinks.directTrackingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn-red py-1.5 px-3 text-[10px] uppercase font-bold flex items-center gap-1"
                                >
                                  <Truck className="w-3.5 h-3.5" /> TRACK PACKAGE
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : null}

                              <button
                                onClick={() => setTrackingOrder(order)}
                                className="btn-black py-1.5 px-3 text-[10px] uppercase font-bold flex items-center gap-1"
                              >
                                <Truck className="w-3.5 h-3.5 text-brand-red" />
                                {trackNo ? 'TRACK PACKAGE Details' : 'Order & Shipment Status'}
                              </button>

                              {order.paymentMethod === 'cashfree' &&
                                order.paymentStatus === 'pending' &&
                                order.orderStatus !== 'Cancelled' && (
                                  <button
                                    type="button"
                                    disabled={retryingPaymentOrderId === order.id}
                                    onClick={() => handleRetryCashfreePayment(order)}
                                    className="btn-red py-1.5 px-3 text-[10px] uppercase font-bold flex items-center gap-1 disabled:opacity-50"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" />
                                    {retryingPaymentOrderId === order.id ? 'Opening...' : 'Pay / Verify Cashfree'}
                                  </button>
                                )}

                              {order.orderStatus === 'Delivered' &&
                                (!order.returnStatus || order.returnStatus === 'Rejected') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReturnModalOrder(order);
                                      setReturnReasonInput('');
                                      setReturnHasDamage(false);
                                      setReturnPhotosInput([]);
                                    }}
                                    className="border border-rose-600 text-rose-700 hover:bg-rose-600 hover:text-white py-1.5 px-3 text-[10px] uppercase font-bold flex items-center gap-1 transition-colors"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    {order.returnStatus === 'Rejected' ? 'Re-Request Return' : 'Request Return'}
                                  </button>
                                )}

                              {['Approved', 'In Transit', 'Dropoff Scheduled'].includes(
                                order.returnStatus || ''
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenDispatchModal(order)}
                                  className="border border-blue-700 bg-blue-50 text-blue-800 hover:bg-blue-700 hover:text-white py-1.5 px-3 text-[10px] uppercase font-bold flex items-center gap-1 transition-colors"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  {order.returnStatus === 'Approved'
                                    ? 'Enter Return Courier / Drop-off'
                                    : 'Update Return Dispatch'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Order Items */}
                          <div className="p-4 divide-y divide-neutral-100">
                            {order.items.map((item, idx) => (
                              <div key={idx} className="py-3 flex items-center gap-4 text-xs">
                                <div className="relative w-14 h-18 bg-neutral-100 shrink-0 border border-neutral-200">
                                  <Image src={item.image} alt={item.name} fill className="object-cover" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className="font-bold text-brand-black uppercase truncate">{item.name}</h4>
                                  <p className="text-[11px] text-neutral-500">
                                    Size: {item.size} • Color: {item.color} • Qty: {item.quantity}
                                  </p>
                                </div>
                                <span className="font-bold text-brand-black">
                                  {formatPrice(item.price * item.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Delivery & Shipment Summary Footer */}
                          <div className="px-4 py-3 bg-neutral-50 border-t border-neutral-100 text-[11px] text-neutral-600 flex flex-wrap justify-between items-center gap-3">
                            <div>
                              <span>
                                Delivery: <strong className="text-neutral-900">{providerName}</strong> (
                                {order.shippingFee === 0 ? 'FREE Shipping' : formatPrice(order.shippingFee)})
                              </span>
                              <span className="block text-neutral-500">
                                {order.deliveryMethodCode === 'local_pickup'
                                  ? `Pickup at ${order.deliverySnapshot?.pickupStoreName || order.shippingAddress.street}`
                                  : `Ship to: ${order.shippingAddress.street}, ${order.shippingAddress.city} — ${
                                      order.shippingPincode || order.shippingAddress.pincode || ''
                                    }`}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-neutral-600 mt-1">
                                <PhoneCall className="w-3 h-3 text-brand-red" />
                                {order.callConfirmationRequested !== false
                                  ? 'Pre-dispatch call confirmation requested'
                                  : 'Pre-dispatch call opted out'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <span>
                                Shipment: <strong className="text-brand-black uppercase">{shipStatus}</strong>
                              </span>
                              {trackNo && (
                                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-brand-black bg-white px-2 py-1 border border-neutral-300">
                                  {trackNo}
                                  <button
                                    type="button"
                                    onClick={() => handleCopyTracking(trackNo)}
                                    title="Copy tracking number"
                                    className="text-neutral-500 hover:text-brand-red"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                </span>
                              )}
                            </div>
                          </div>

                          {(order.orderStatus === 'Returned' ||
                            Boolean(order.returnStatus) ||
                            order.paymentStatus === 'refunded') && (
                            <div className="px-4 py-3 bg-purple-50 border-t border-purple-200 text-[11px] text-purple-900 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <strong className="uppercase">Return &amp; Refund Status:</strong>{' '}
                                  {getAutoReturnSummaryText(order, formatPrice, primaryStore.storeName)}
                                </div>
                                {order.returnStatus && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-white border border-purple-300 text-purple-900">
                                    Return: {order.returnStatus}
                                  </span>
                                )}
                              </div>

                              {order.returnStatus === 'Approved' && primaryStore.address && (
                                <div className="p-2.5 bg-white border border-purple-200 text-neutral-700 space-y-1">
                                  <span className="font-bold uppercase text-[10px] text-purple-900 block">
                                    Store Return Address (Self Drop-off or Courier Destination)
                                  </span>
                                  <span>
                                    {primaryStore.storeName}, {primaryStore.address}, {primaryStore.city},{' '}
                                    {primaryStore.state} — {primaryStore.pincode}
                                    {primaryStore.contactPhone ? ` · Phone: ${primaryStore.contactPhone}` : ''}
                                  </span>
                                </div>
                              )}

                              {order.returnPhotos && order.returnPhotos.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <span className="text-[10px] font-bold uppercase text-purple-800">
                                    Uploaded Photos:
                                  </span>
                                  {order.returnPhotos.map((photoUrl, pIdx) => (
                                    <a
                                      key={pIdx}
                                      href={photoUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="relative w-12 h-12 border border-purple-300 bg-white overflow-hidden hover:opacity-80"
                                      title={`View uploaded return photo ${pIdx + 1}`}
                                    >
                                      <Image src={photoUrl} alt={`Return photo ${pIdx + 1}`} fill className="object-cover" />
                                    </a>
                                  ))}
                                </div>
                              )}

                              {order.returnReason && (
                                <span className="block text-purple-800">
                                  <strong>Your Reason:</strong> {order.returnReason}
                                </span>
                              )}
                              {order.returnAdminNote && (
                                <span className="block text-purple-800">
                                  <strong>Store Review Note:</strong> {order.returnAdminNote}
                                </span>
                              )}
                              {order.returnDeliveryMode === 'courier' && order.returnTrackingNumber && (
                                <span className="block font-mono text-[10px] text-purple-900">
                                  Return Courier: {order.returnCourierName} · AWB: {order.returnTrackingNumber}
                                </span>
                              )}
                              {order.refundId && (
                                <span className="block text-[10px] font-mono text-purple-800">
                                  Refund Ref: {order.refundId}
                                  {order.refundReference && order.refundReference !== order.refundId
                                    ? ` · Payout Ref: ${order.refundReference}`
                                    : ''}
                                </span>
                              )}
                              {order.refundReason && (
                                <span className="block text-purple-700">
                                  <strong>Refund Details:</strong> {order.refundReason}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: WISHLIST */}
            {activeTab === 'wishlist' && (
              <div>
                <h2 className="text-base font-black uppercase tracking-tight text-brand-black mb-6 pb-4 border-b border-neutral-200">
                  Saved Wishlist Items ({wishlist.length})
                </h2>

                {wishlistProducts.length === 0 ? (
                  <div className="text-center py-12 text-neutral-400">
                    <Heart className="w-12 h-12 mx-auto mb-3 text-neutral-300" />
                    <p className="text-xs">Your wishlist is empty. Explore our catalog and tap the heart icon to save garments.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {wishlistProducts.map((p) => (
                      <div key={p.id} className="border border-neutral-200 p-3 bg-white flex flex-col justify-between">
                        <div>
                          <div className="relative aspect-[3/4] bg-neutral-100 mb-3 overflow-hidden">
                            <Image src={p.images[0]} alt={p.name} fill className="object-cover" />
                          </div>
                          <h4 className="text-xs font-bold text-brand-black uppercase line-clamp-1">{p.name}</h4>
                          <span className="text-xs font-black text-brand-red mt-1 block">{formatPrice(p.price)}</span>
                        </div>
                        <div className="mt-4 flex gap-2">
                          <button
                            onClick={() => addToCart(p, p.sizes[0] || 'M', p.colors[0]?.name || 'Standard', 1)}
                            className="flex-1 btn-red py-2 text-[10px] uppercase font-bold"
                          >
                            Move to Bag
                          </button>
                          <button
                            onClick={() => toggleWishlist(p.id)}
                            className="p-2 border border-neutral-300 hover:text-brand-red text-neutral-500"
                            title="Remove from wishlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: SAVED ADDRESSES */}
            {activeTab === 'addresses' && (
              <div>
                <div className="flex justify-between items-center mb-6 pb-4 border-b border-neutral-200">
                  <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
                    Saved Delivery Addresses ({user.addresses.length})
                  </h2>
                  <button
                    onClick={() => setIsAddressModalOpen(true)}
                    className="btn-red py-2 px-3 text-xs uppercase font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Address
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {user.addresses.map((addr) => (
                    <div key={addr.id} className={`p-4 border text-xs flex flex-col justify-between ${
                      addr.isDefault ? 'border-brand-black bg-neutral-50 shadow-sm' : 'border-neutral-200 bg-white'
                    }`}>
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold uppercase text-brand-black">{addr.name}</span>
                            <span className="text-[9px] uppercase px-1.5 py-0.5 bg-neutral-200 font-bold">
                              {addr.type || 'Home'}
                            </span>
                          </div>
                          {addr.isDefault && (
                            <span className="text-[10px] font-bold uppercase text-brand-red">Default</span>
                          )}
                        </div>
                        <p className="text-neutral-600 leading-relaxed">
                          {addr.street}<br />
                          {addr.landmark && `${addr.landmark}, `}{addr.city}, {addr.state} - {addr.pincode}<br />
                          Phone: {addr.phone}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-neutral-200 flex justify-between items-center">
                        {!addr.isDefault && (
                          <button
                            onClick={() => setDefaultAddress(addr.id)}
                            className="text-brand-black hover:text-brand-red font-bold uppercase text-[10px]"
                          >
                            Set As Default
                          </button>
                        )}
                        <button
                          onClick={() => removeAddress(addr.id)}
                          className="text-neutral-400 hover:text-brand-red ml-auto text-[10px] uppercase font-bold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: PROFILE SETTINGS */}
            {activeTab === 'profile' && (
              <div>
                <h2 className="text-base font-black uppercase tracking-tight text-brand-black mb-6 pb-4 border-b border-neutral-200">
                  Profile Management
                </h2>

                <form onSubmit={handleSaveProfile} className="space-y-4 max-w-md text-xs">
                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Full Name</label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                    />
                  </div>

                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Primary Email</label>
                    <input
                      type="email"
                      disabled
                      value={user.email}
                      className="w-full border border-neutral-200 p-2.5 bg-neutral-100 text-neutral-500 cursor-not-allowed"
                    />
                    <span className="text-[10px] text-neutral-400 mt-1 block">Email address cannot be changed directly.</span>
                  </div>

                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                    />
                  </div>

                  <button type="submit" className="btn-red py-3 px-6 uppercase font-bold tracking-wider">
                    Save Profile Changes
                  </button>
                </form>

                {/* Two-Factor Authentication (2F-Verify via Email OTP) */}
                <div className="mt-10 pt-8 border-t border-neutral-200 max-w-md space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black uppercase tracking-tight text-brand-black flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-brand-red" />
                      <span>2F-Verify (2-Step Email OTP)</span>
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                        twoFactorGlobalRequired || twoFactorEnabled
                          ? 'bg-green-100 text-green-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {twoFactorGlobalRequired
                        ? 'Required Globally'
                        : twoFactorEnabled
                        ? 'Active'
                        : 'Recommended · Off'}
                    </span>
                  </div>

                  <div className="p-4 bg-neutral-50 border border-neutral-200 space-y-3 text-xs">
                    <p className="text-neutral-600 leading-relaxed">
                      When <strong>2F-Verify</strong> is turned ON, signing in with your password requires a one-time 6-digit verification OTP sent to{' '}
                      <strong>{user.email}</strong> via Resend.
                    </p>

                    {!twoFactorEnabled && !twoFactorGlobalRequired && !enable2FAOtpOpen && (
                      <button
                        type="button"
                        disabled={isUpdating2FA}
                        onClick={handleStartEnable2FA}
                        className="btn-red py-2.5 px-4 text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                      >
                        {isUpdating2FA ? 'Sending OTP...' : 'Turn On 2F-Verify'}
                      </button>
                    )}

                    {!twoFactorEnabled && !twoFactorGlobalRequired && enable2FAOtpOpen && (
                      <form onSubmit={handleConfirmEnable2FA} className="space-y-2.5 pt-2 border-t border-neutral-200">
                        <p className="text-[11px] font-semibold text-neutral-700">
                          Enter the 6-digit OTP sent to {user.email} to turn ON 2F-Verify:
                        </p>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="\d{6}"
                          maxLength={6}
                          required
                          value={enable2FAOtpCode}
                          onChange={(e) => setEnable2FAOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="6-digit OTP"
                          className="w-full border border-neutral-300 bg-white p-2 font-mono text-sm tracking-widest"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={isUpdating2FA}
                            className="btn-red py-2 px-4 text-[11px] font-bold uppercase disabled:opacity-50"
                          >
                            {isUpdating2FA ? 'Verifying...' : 'Confirm Turn On'}
                          </button>
                          <button
                            type="button"
                            disabled={twoFactorOtpCooldownSec > 0 || isUpdating2FA}
                            onClick={handleStartEnable2FA}
                            className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase disabled:opacity-50"
                          >
                            {twoFactorOtpCooldownSec > 0 ? `Resend (${twoFactorOtpCooldownSec}s)` : 'Resend OTP'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEnable2FAOtpOpen(false);
                              setEnable2FAOtpCode('');
                            }}
                            className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {twoFactorEnabled && !twoFactorGlobalRequired && !disable2FAOtpOpen && (
                      <button
                        type="button"
                        disabled={isUpdating2FA}
                        onClick={handleStartDisable2FA}
                        className="border border-neutral-300 bg-white hover:border-red-600 hover:text-red-700 py-2 px-4 text-[11px] font-bold uppercase disabled:opacity-50"
                      >
                        {isUpdating2FA ? 'Sending OTP...' : 'Turn Off 2F-Verify'}
                      </button>
                    )}

                    {disable2FAOtpOpen && (
                      <form onSubmit={handleConfirmDisable2FA} className="space-y-2.5 pt-2 border-t border-neutral-200">
                        <p className="text-[11px] font-semibold text-neutral-700">
                          Enter the 6-digit OTP sent to {user.email} to turn off 2F-Verify:
                        </p>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="\d{6}"
                          maxLength={6}
                          required
                          value={disable2FAOtpCode}
                          onChange={(e) => setDisable2FAOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="6-digit OTP"
                          className="w-full border border-neutral-300 bg-white p-2 font-mono text-sm tracking-widest"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={isUpdating2FA}
                            className="btn-black py-2 px-4 text-[11px] font-bold uppercase disabled:opacity-50"
                          >
                            {isUpdating2FA ? 'Confirming...' : 'Confirm Turn Off'}
                          </button>
                          <button
                            type="button"
                            disabled={twoFactorOtpCooldownSec > 0 || isUpdating2FA}
                            onClick={handleStartDisable2FA}
                            className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase disabled:opacity-50"
                          >
                            {twoFactorOtpCooldownSec > 0 ? `Resend (${twoFactorOtpCooldownSec}s)` : 'Resend OTP'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDisable2FAOtpOpen(false)}
                            className="border border-neutral-300 bg-white py-2 px-3 text-[11px] font-bold uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>

                {/* Password & Email Reset Section */}
                <div className="mt-10 pt-8 border-t border-neutral-200 max-w-md space-y-6">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-tight text-brand-black flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-brand-red" />
                      <span>Password &amp; Security</span>
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1">
                      Update your password directly or send a password reset link to <strong>{user.email}</strong>.
                    </p>
                  </div>

                  <div className="p-4 bg-neutral-50 border border-neutral-200 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs">
                        <span className="font-bold uppercase text-brand-black block">Reset via Email</span>
                        <span className="text-[11px] text-neutral-500">Receive a secure verification link in your inbox.</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleProfileSendResetEmail}
                        disabled={isSendingResetEmail}
                        className="btn-outline py-2 px-3 text-[11px] shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isSendingResetEmail ? 'Sending...' : 'Send Reset Email'}</span>
                      </button>
                    </div>
                    {profileResetMsg && (
                      <p className="text-[11px] text-green-700 font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{profileResetMsg}</span>
                      </p>
                    )}
                  </div>

                  <form onSubmit={handleProfilePasswordChange} className="space-y-4 text-xs">
                    <div>
                      <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={profileNewPassword}
                        onChange={(e) => setProfileNewPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                      />
                    </div>

                    <div>
                      <label className="font-bold uppercase tracking-wider text-brand-black block mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={profileConfirmPassword}
                        onChange={(e) => setProfileConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isProfilePasswordSaving}
                      className="btn-black py-3 px-6 uppercase font-bold tracking-wider disabled:opacity-50"
                    >
                      {isProfilePasswordSaving ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Order & Shipment Tracking Modal */}
      {trackingOrder && (() => {
        const trackNo = trackingOrder.shipment?.trackingNumber || trackingOrder.trackingNumber;
        const providerName =
          trackingOrder.shipment?.providerName || trackingOrder.deliveryMethodName || 'Delivery';
        const shipmentStatus = trackingOrder.shipment?.shipmentStatus || 'Not Booked';
        const trackLinks = buildSafeTrackingLink({
          trackingNumber: trackNo,
          explicitTrackingUrl: trackingOrder.shipment?.trackingUrl,
          providerCode: trackingOrder.shipment?.providerCode || trackingOrder.deliveryMethodCode,
          providers: deliveryProviders,
        });
        const events = trackingOrder.shipment?.events || [];

        return (
          <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setTrackingOrder(null)} />
            <div className="relative bg-white w-full max-w-xl p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
                <div>
                  <span className="text-[10px] uppercase font-bold text-brand-red block">
                    SHIPMENT & TRACKING DETAILS
                  </span>
                  <h3 className="text-lg font-black uppercase text-brand-black">
                    Order #{trackingOrder.orderNumber}
                  </h3>
                </div>
                <button onClick={() => setTrackingOrder(null)}>
                  <X className="w-5 h-5 text-neutral-400 hover:text-black" />
                </button>
              </div>

              <div className="my-5 p-4 bg-neutral-100 border border-neutral-200 text-xs grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] text-neutral-500 block uppercase font-bold">
                    {providerName} Tracking No
                  </span>
                  {trackNo ? (
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono font-bold text-brand-black">{trackNo}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyTracking(trackNo)}
                        className="text-neutral-500 hover:text-brand-red flex items-center gap-1 text-[11px] font-bold"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                    </div>
                  ) : (
                    <span className="text-neutral-500 font-medium">Awaiting manual courier booking</span>
                  )}
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] text-neutral-500 block uppercase font-bold">
                    Shipment Status
                  </span>
                  <span className="font-bold text-brand-red">{shipmentStatus}</span>
                </div>
              </div>

              {/* Official Courier Tracking CTA / Official Page Fallback */}
              {trackNo && (
                <div className="mb-6 flex flex-wrap gap-2">
                  {trackLinks.directTrackingUrl ? (
                    <a
                      href={trackLinks.directTrackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-red py-2.5 px-4 text-xs font-bold uppercase inline-flex items-center gap-1.5"
                    >
                      <Truck className="w-4 h-4" /> TRACK PACKAGE
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : trackLinks.officialPortalUrl ? (
                    <a
                      href={trackLinks.officialPortalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-red py-2.5 px-4 text-xs font-bold uppercase inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4" /> Open {trackLinks.officialPortalLabel}
                    </a>
                  ) : null}
                </div>
              )}

              {/* Shipment Events Timeline (or fallback order progress) */}
              {events.length > 0 ? (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-black">
                    Shipment History
                  </h4>
                  <div className="space-y-4 relative pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-brand-red">
                    {events.map((ev) => (
                      <div key={ev.id} className="relative">
                        <span className="absolute -left-6 top-0.5 w-4 h-4 rounded-full border-2 border-white bg-brand-red" />
                        <div className="flex justify-between items-start gap-2">
                          <h5 className="text-xs font-bold uppercase text-brand-black">{ev.status}</h5>
                          <span className="text-[10px] text-neutral-400">
                            {new Date(ev.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600">{ev.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4 relative pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-brand-red">
                  {trackingOrder.orderStatus === 'Cancelled' || trackingOrder.orderStatus === 'Returned' ? (
                    <div className="p-4 bg-red-50 border border-red-200 text-xs text-red-800">
                      This order is marked as <strong>{trackingOrder.orderStatus}</strong>. Contact support for assistance.
                    </div>
                  ) : (
                    ORDER_STATUS_FLOW.map((step, idx) => {
                      const isCompleted = idx <= getStatusStepIndex(trackingOrder.orderStatus);
                      const isCurrent = idx === getStatusStepIndex(trackingOrder.orderStatus);
                      return (
                        <div key={step} className="relative">
                          <span
                            className={`absolute -left-6 top-0.5 w-4 h-4 rounded-full border-2 border-white ${
                              isCompleted ? 'bg-brand-red' : 'bg-neutral-300'
                            }`}
                          />
                          <h4
                            className={`text-xs font-bold uppercase tracking-wide ${
                              isCompleted ? 'text-brand-black' : 'text-neutral-400'
                            }`}
                          >
                            {step}
                            {isCurrent && <span className="ml-2 text-[9px] text-brand-red normal-case">(current)</span>}
                          </h4>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              <button
                onClick={() => setTrackingOrder(null)}
                className="mt-8 w-full btn-black py-3 text-xs uppercase font-bold tracking-wider"
              >
                Close Tracker
              </button>
            </div>
          </div>
        );
      })()}

      {/* Request Return Modal (Reason + Damage Photo Upload) */}
      {returnModalOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !isSubmittingReturn && setReturnModalOrder(null)}
          />
          <div className="relative bg-white w-full max-w-lg p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h3 className="text-base font-black uppercase text-brand-black">
                  Request Garment Return
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Order #{returnModalOrder.orderNumber} · {formatPrice(returnModalOrder.total)}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingReturn}
                onClick={() => setReturnModalOrder(null)}
              >
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturnRequest} className="mt-4 space-y-4 text-xs">
              <div className="p-3 bg-neutral-50 border border-neutral-200 text-[11px] text-neutral-600 leading-relaxed">
                <strong>Step 1:</strong> Submit your reason and damage/condition photos. Once admin approves, return the item directly to our store or by courier, and enter your tracking ID. Refund is issued once the store receives and verifies the product.
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1.5">
                  Return Category
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReturnHasDamage(false)}
                    className={`p-2.5 border font-bold uppercase text-[10px] text-center ${
                      !returnHasDamage
                        ? 'border-brand-black bg-brand-black text-white'
                        : 'border-neutral-300 text-neutral-700'
                    }`}
                  >
                    Size / Fit / Other
                  </button>
                  <button
                    type="button"
                    onClick={() => setReturnHasDamage(true)}
                    className={`p-2.5 border font-bold uppercase text-[10px] text-center ${
                      returnHasDamage
                        ? 'border-brand-red bg-red-50 text-brand-red'
                        : 'border-neutral-300 text-neutral-700'
                    }`}
                  >
                    Damaged / Defective Item
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  Reason for Return *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={returnReasonInput}
                  onChange={(e) => setReturnReasonInput(e.target.value)}
                  placeholder="Describe size issue, stitching/fabric defect, or parcel damage clearly..."
                  className="w-full border border-neutral-300 p-2.5 bg-neutral-50 focus:outline-none focus:border-brand-black"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold uppercase text-brand-black">
                    Photos of Damage / Garment Tags {returnHasDamage ? '*' : '(Optional, up to 4)'}
                  </label>
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 border border-brand-black text-[10px] font-bold uppercase cursor-pointer ${
                      isUploadingReturnPhoto || returnPhotosInput.length >= 4
                        ? 'opacity-50 pointer-events-none'
                        : 'hover:bg-brand-black hover:text-white'
                    }`}
                  >
                    {isUploadingReturnPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    {isUploadingReturnPhoto ? 'Uploading...' : 'Upload Photos'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      multiple
                      className="hidden"
                      disabled={isUploadingReturnPhoto || returnPhotosInput.length >= 4}
                      onChange={handleUploadReturnPhotos}
                    />
                  </label>
                </div>

                {returnPhotosInput.length > 0 ? (
                  <div className="flex flex-wrap gap-2 p-2.5 bg-neutral-50 border border-neutral-200">
                    {returnPhotosInput.map((url, idx) => (
                      <div key={idx} className="relative w-16 h-16 border border-neutral-300 bg-white">
                        <Image src={url} alt={`Return photo ${idx + 1}`} fill className="object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setReturnPhotosInput((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-brand-red text-white flex items-center justify-center text-[10px]"
                          title="Remove photo"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-neutral-500 p-2.5 border border-dashed border-neutral-300 bg-neutral-50">
                    {returnHasDamage
                      ? 'Please upload clear photo(s) showing any tear, stain, or wrong garment before sending back.'
                      : 'Upload photos if applicable (max 5 MB per photo).'}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmittingReturn || isUploadingReturnPhoto}
                  onClick={() => setReturnModalOrder(null)}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReturn || isUploadingReturnPhoto}
                  className="flex-1 btn-red py-2.5 text-xs text-center font-bold uppercase disabled:opacity-50"
                >
                  {isSubmittingReturn ? 'Submitting...' : 'Submit Return Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Dispatch / Courier Details Modal (Once Admin Approved) */}
      {dispatchModalOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !isSubmittingDispatch && setDispatchModalOrder(null)}
          />
          <div className="relative bg-white w-full max-w-lg p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <div>
                <h3 className="text-base font-black uppercase text-brand-black">
                  Send Return Item to Store
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Order #{dispatchModalOrder.orderNumber}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingDispatch}
                onClick={() => setDispatchModalOrder(null)}
              >
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturnDispatch} className="mt-4 space-y-4 text-xs">
              {primaryStore.address && (
                <div className="p-3 bg-neutral-50 border border-neutral-200 space-y-1 text-[11px]">
                  <strong className="uppercase text-brand-black flex items-center gap-1">
                    <Store className="w-3.5 h-3.5 text-brand-red" /> Store Return Destination
                  </strong>
                  <p className="text-neutral-700">
                    {primaryStore.storeName}, {primaryStore.address}, {primaryStore.city},{' '}
                    {primaryStore.state} — {primaryStore.pincode}
                  </p>
                  {primaryStore.contactPhone && (
                    <p className="text-neutral-500">Store Phone: {primaryStore.contactPhone}</p>
                  )}
                </div>
              )}

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1.5">
                  How are you returning the product? *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDispatchMode('courier')}
                    className={`p-3 border font-bold uppercase text-[10px] text-left ${
                      dispatchMode === 'courier'
                        ? 'border-brand-red bg-red-50/40 text-brand-black'
                        : 'border-neutral-300 text-neutral-600'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-brand-red mb-1" />
                    Send via Courier
                    <span className="block font-normal normal-case text-neutral-500 mt-0.5">
                      Enter Courier &amp; Tracking ID
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDispatchMode('self_dropoff')}
                    className={`p-3 border font-bold uppercase text-[10px] text-left ${
                      dispatchMode === 'self_dropoff'
                        ? 'border-brand-red bg-red-50/40 text-brand-black'
                        : 'border-neutral-300 text-neutral-600'
                    }`}
                  >
                    <Store className="w-4 h-4 text-brand-red mb-1" />
                    Return to Store Myself
                    <span className="block font-normal normal-case text-neutral-500 mt-0.5">
                      Hand over directly at shop
                    </span>
                  </button>
                </div>
              </div>

              {dispatchMode === 'courier' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold uppercase text-brand-black block mb-1">
                      Courier Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={dispatchCourierName}
                      onChange={(e) => setDispatchCourierName(e.target.value)}
                      placeholder="E.g. ST Courier, India Post, DTDC"
                      className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
                    />
                  </div>
                  <div>
                    <label className="font-bold uppercase text-brand-black block mb-1">
                      Courier Tracking ID / AWB *
                    </label>
                    <input
                      type="text"
                      required
                      value={dispatchTrackingNumber}
                      onChange={(e) => setDispatchTrackingNumber(e.target.value)}
                      placeholder="E.g. ST123456789"
                      className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">
                  {dispatchMode === 'courier'
                    ? 'Dispatch Notes (Optional)'
                    : 'Planned Store Drop-off Date / Time (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={dispatchNotes}
                  onChange={(e) => setDispatchNotes(e.target.value)}
                  placeholder={
                    dispatchMode === 'courier'
                      ? 'Booked today, expected to reach Tenkasi store in 2 days'
                      : 'Dropping off at Tenkasi store tomorrow around 5 PM'
                  }
                  className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmittingDispatch}
                  onClick={() => setDispatchModalOrder(null)}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispatch}
                  className="flex-1 btn-red py-2.5 text-xs text-center font-bold uppercase disabled:opacity-50"
                >
                  {isSubmittingDispatch
                    ? 'Saving...'
                    : dispatchMode === 'courier'
                    ? 'Save Return Courier Details'
                    : 'Confirm Self Store Drop-off'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Address Modal */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsAddressModalOpen(false)} />
          <div className="relative bg-white w-full max-w-lg p-6 sm:p-8 shadow-2xl border border-neutral-300 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <h3 className="text-base font-black uppercase text-brand-black">Add New Address</h3>
              <button onClick={() => setIsAddressModalOpen(false)}>
                <X className="w-5 h-5 text-neutral-400 hover:text-black" />
              </button>
            </div>

            <form onSubmit={handleCreateAddress} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Recipient Name *</label>
                  <input
                    type="text"
                    required
                    value={newAddrName}
                    onChange={(e) => setNewAddrName(e.target.value)}
                    placeholder="Rohit Sharma"
                    className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">Mobile Phone *</label>
                  <input
                    type="tel"
                    required
                    value={newAddrPhone}
                    onChange={(e) => setNewAddrPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Street Address *</label>
                <input
                  type="text"
                  required
                  value={newAddrStreet}
                  onChange={(e) => setNewAddrStreet(e.target.value)}
                  placeholder="Flat 402, High Street Towers"
                  className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={newAddrCity}
                    onChange={(e) => setNewAddrCity(e.target.value)}
                    placeholder="Mumbai"
                    className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={newAddrState}
                    onChange={(e) => setNewAddrState(e.target.value)}
                    placeholder="Maharashtra"
                    className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
                <div>
                  <label className="font-bold uppercase text-brand-black block mb-1">PIN *</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={newAddrPincode}
                    onChange={(e) => setNewAddrPincode(e.target.value)}
                    placeholder="400001"
                    className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold uppercase text-brand-black block mb-1">Landmark</label>
                <input
                  type="text"
                  value={newAddrLandmark}
                  onChange={(e) => setNewAddrLandmark(e.target.value)}
                  placeholder="Near Metro Station"
                  className="w-full border p-2 bg-neutral-50 focus:border-brand-black"
                />
              </div>

              <div className="pt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  className="flex-1 btn-outline py-2.5 text-xs text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 btn-red py-2.5 text-xs text-center"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen py-24 flex items-center justify-center">
        <span className="text-xs uppercase font-bold tracking-widest text-neutral-400 animate-pulse">
          Loading Client Portal...
        </span>
      </div>
    }>
      <AccountContent />
    </Suspense>
  );
}
