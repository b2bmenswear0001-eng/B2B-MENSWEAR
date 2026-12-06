'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '@/lib/apiClient';
import { useStore } from '@/context/StoreContext';
import { ShippingSettings, SiteSettings, StoreLocation } from '@/types';
import { StoreMap } from '@/components/maps/StoreMap';
import { MapPin, Navigation, Save, Store, Loader2, ExternalLink, ShieldCheck, Search } from 'lucide-react';

interface GeocodeSuggestion {
  displayName: string;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export const AdminStorePickupManager: React.FC = () => {
  const { showToast, refreshDeliveryConfig, applyLocalSiteSettings } = useStore();
  const [store, setStore] = useState<StoreLocation | null>(null);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingStore, setIsSavingStore] = useState(false);
  const [isSavingSite, setIsSavingSite] = useState(false);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [mapSuggestions, setMapSuggestions] = useState<GeocodeSuggestion[]>([]);

  const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

  useEffect(() => {
    apiRequest<{
      settings: ShippingSettings;
      primaryStore: StoreLocation;
      siteSettings: SiteSettings;
    }>('/api/admin/delivery/settings')
      .then((res) => {
        if (res.ok) {
          setShippingSettings(res.data.settings);
          setStore(res.data.primaryStore);
          setSiteSettings(res.data.siteSettings);
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation || !store) {
      showToast('Browser geolocation is unavailable', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStore({
          ...store,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        });
        showToast('Store coordinates captured from current device location', 'success');
      },
      () => showToast('Location permission denied', 'error')
    );
  };

  const handleSearchMapLocation = async () => {
    const q = mapSearchQuery.trim();
    if (q.length < 2) {
      showToast('Enter a street, city, or PIN code to search on the map', 'error');
      return;
    }
    setIsSearchingMap(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not search location', 'error');
        return;
      }
      const rows = Array.isArray(data.results) ? data.results : [];
      setMapSuggestions(rows);
      if (rows.length === 0) {
        showToast('No matching places found — try a nearby city or landmark', 'info');
      }
    } catch {
      showToast('Map search service unreachable', 'error');
    } finally {
      setIsSearchingMap(false);
    }
  };

  const handleApplySuggestion = (item: GeocodeSuggestion) => {
    if (!store) return;
    setStore({
      ...store,
      latitude: Number(item.latitude.toFixed(6)),
      longitude: Number(item.longitude.toFixed(6)),
      address: store.address || item.address || '',
      city: store.city || item.city || '',
      state: store.state || item.state || '',
      pincode: store.pincode || item.pincode || '',
    });
    setMapSuggestions([]);
    showToast('Store pin moved to selected location', 'success');
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !shippingSettings) return;
    setIsSavingStore(true);
    try {
      const res = await apiRequest<{
        primaryStore: StoreLocation;
        settings: ShippingSettings;
      }>('/api/admin/delivery/settings', {
        method: 'PUT',
        body: JSON.stringify({
          storeLocation: store,
          shippingSettings: {
            ...shippingSettings,
            pickupEnabled: store.isActive,
            pickupRadiusKm: store.pickupRadiusKm,
          },
        }),
      });
      if (!res.ok) {
        showToast(res.data.error || 'Failed to save store pickup settings', 'error');
        return;
      }
      setStore(res.data.primaryStore);
      setShippingSettings(res.data.settings);
      await refreshDeliveryConfig();
      showToast('Store pickup settings and coordinates saved', 'success');
    } finally {
      setIsSavingStore(false);
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSettings) return;
    setIsSavingSite(true);
    try {
      const res = await apiRequest<{ siteSettings: SiteSettings }>('/api/admin/delivery/settings', {
        method: 'PUT',
        body: JSON.stringify({ siteSettings }),
      });
      if (!res.ok) {
        showToast(res.data.error || 'Failed to save business settings', 'error');
        return;
      }
      setSiteSettings(res.data.siteSettings);
      applyLocalSiteSettings(res.data.siteSettings);
      await refreshDeliveryConfig();
      showToast('Business & policy settings saved', 'success');
    } finally {
      setIsSavingSite(false);
    }
  };

  if (isLoading || !store || !siteSettings) {
    return (
      <div className="bg-white p-10 border border-neutral-200 flex items-center justify-center gap-2 text-xs font-bold uppercase text-neutral-500">
        <Loader2 className="w-4 h-4 animate-spin text-brand-red" /> Loading Store & Policy Configuration...
      </div>
    );
  }

  const mapsSearchUrl =
    store.latitude != null && store.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${store.latitude},${store.longitude}`
      : null;

  return (
    <div className="space-y-8 animate-fade-in text-xs">
      {/* 1. LOCAL STORE PICKUP SETTINGS */}
      <form onSubmit={handleSaveStore} className="bg-white p-6 border border-neutral-200 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
          <div>
            <h2 className="text-base font-black uppercase tracking-tight text-brand-black flex items-center gap-2">
              <Store className="w-5 h-5 text-brand-red" /> In-Store Self Collection &amp; Coordinates
            </h2>
            <p className="text-neutral-500 mt-1">
              Customers within the configured radius (default 5 KM) using browser Geolocation can choose In-Store Self Collection and come collect their order at the store.
            </p>
          </div>
          <label className="flex items-center gap-2 bg-neutral-50 border border-neutral-300 px-3 py-2 cursor-pointer font-bold">
            <input
              type="checkbox"
              checked={store.isActive}
              onChange={(e) => setStore({ ...store, isActive: e.target.checked })}
              className="accent-brand-red"
            />
            <span>{store.isActive ? 'Pickup ON' : 'Pickup OFF'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">Store Name *</label>
            <input
              type="text"
              required
              value={store.storeName}
              onChange={(e) => setStore({ ...store, storeName: e.target.value })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Pickup Radius (KM)</label>
            <input
              type="number"
              min={0.5}
              step="0.5"
              value={store.pickupRadiusKm}
              onChange={(e) => setStore({ ...store, pickupRadiusKm: Number(e.target.value) || 5 })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-bold"
            />
          </div>
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">Store Street Address</label>
          <input
            type="text"
            value={store.address}
            onChange={(e) => setStore({ ...store, address: e.target.value })}
            placeholder="Full physical store address"
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">City</label>
            <input
              type="text"
              value={store.city}
              onChange={(e) => setStore({ ...store, city: e.target.value })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">State</label>
            <input
              type="text"
              value={store.state}
              onChange={(e) => setStore({ ...store, state: e.target.value })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Store PIN Code</label>
            <input
              type="text"
              maxLength={6}
              value={store.pincode}
              onChange={(e) => setStore({ ...store, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono"
            />
          </div>
        </div>

        <div className="p-4 border border-neutral-200 bg-neutral-50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold uppercase text-brand-black flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-brand-red" /> Store GPS Coordinates &amp; Interactive Pin Picker
            </span>
            <button
              type="button"
              onClick={handleUseCurrentGps}
              className="btn-outline px-3 py-1.5 text-[11px] font-bold uppercase flex items-center gap-1.5 bg-white"
            >
              <Navigation className="w-3.5 h-3.5 text-brand-red" /> Fill Current Device Coordinates
            </button>
          </div>

          {/* Free OpenStreetMap Address / PIN Code Finder */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={mapSearchQuery}
                  onChange={(e) => setMapSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchMapLocation();
                    }
                  }}
                  placeholder="Search store address, neighborhood, city, or PIN code..."
                  className="w-full border border-neutral-300 pl-8 pr-3 py-2 bg-white text-xs focus:outline-none focus:border-brand-black"
                />
              </div>
              <button
                type="button"
                onClick={handleSearchMapLocation}
                disabled={isSearchingMap}
                className="btn-black px-4 py-2 text-[11px] font-bold uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isSearchingMap ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>{isSearchingMap ? 'Searching...' : 'Find on Map'}</span>
              </button>
            </div>

            {mapSuggestions.length > 0 && (
              <div className="border border-neutral-300 bg-white divide-y divide-neutral-100 max-h-44 overflow-y-auto shadow-sm">
                {mapSuggestions.map((item, idx) => (
                  <button
                    key={`${item.latitude}-${item.longitude}-${idx}`}
                    type="button"
                    onClick={() => handleApplySuggestion(item)}
                    className="w-full text-left px-3 py-2 hover:bg-neutral-50 flex items-start justify-between gap-3 transition-colors"
                  >
                    <span className="text-[11px] text-neutral-800 font-medium">{item.displayName}</span>
                    <span className="text-[10px] font-mono text-brand-red shrink-0">
                      {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Free OpenStreetMap Picker */}
          <StoreMap
            latitude={store.latitude}
            longitude={store.longitude}
            pickupRadiusKm={store.pickupRadiusKm}
            storeName={store.storeName}
            addressLabel={[store.address, store.city, store.state, store.pincode].filter(Boolean).join(', ')}
            interactive={true}
            heightClassName="h-72"
            onSelectLocation={({ latitude, longitude }) =>
              setStore((prev) => (prev ? { ...prev, latitude, longitude } : prev))
            }
          />
          <p className="text-[11px] text-neutral-500">
            Click anywhere on the map or drag the red pin to set your exact store coordinates. The shaded circle shows your{' '}
            <strong>{store.pickupRadiusKm || 5} KM</strong> in-store self collection zone.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold uppercase block mb-1">Latitude (-90 to 90)</label>
              <input
                type="number"
                step="any"
                value={store.latitude ?? ''}
                onChange={(e) =>
                  setStore({
                    ...store,
                    latitude: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                placeholder="e.g. 13.082680"
                className="w-full border border-neutral-300 p-2 bg-white font-mono"
              />
            </div>
            <div>
              <label className="font-bold uppercase block mb-1">Longitude (-180 to 180)</label>
              <input
                type="number"
                step="any"
                value={store.longitude ?? ''}
                onChange={(e) =>
                  setStore({
                    ...store,
                    longitude: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                placeholder="e.g. 80.270718"
                className="w-full border border-neutral-300 p-2 bg-white font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
            <span>
              Map Engine:{' '}
              <strong>
                OpenStreetMap Interactive Map (Free · No API Key Required)
                {GOOGLE_MAPS_API_KEY ? ' · Google Maps Embed Key Also Active' : ''}
              </strong>
            </span>
            {mapsSearchUrl && (
              <a
                href={mapsSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-red font-bold hover:underline flex items-center gap-1"
              >
                Verify Pin in Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">Store Opening Hours</label>
            <input
              type="text"
              value={store.openingHours}
              onChange={(e) => setStore({ ...store, openingHours: e.target.value })}
              placeholder="e.g. Mon - Sat: 10:00 AM - 8:30 PM"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Pickup Desk Phone</label>
            <input
              type="text"
              value={store.contactPhone}
              onChange={(e) => setStore({ ...store, contactPhone: e.target.value })}
              placeholder="Store phone number"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">Customer Pickup Instructions</label>
          <textarea
            rows={2}
            value={store.pickupInstructions}
            onChange={(e) => setStore({ ...store, pickupInstructions: e.target.value })}
            placeholder="Wait for 'Ready for Pickup' status before visiting; bring order ID."
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
          />
        </div>

        <button
          type="submit"
          disabled={isSavingStore}
          className="btn-red py-2.5 px-6 font-bold uppercase flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSavingStore ? 'Saving Store Settings...' : 'Save Store Pickup Settings'}
        </button>
      </form>

      {/* 2. CONFIGURABLE BUSINESS & POLICY INFO (FOR MERCHANT VERIFICATION) */}
      <form onSubmit={handleSaveSiteSettings} className="bg-white p-6 border border-neutral-200 shadow-sm space-y-5">
        <div className="border-b border-neutral-200 pb-3">
          <h2 className="text-base font-black uppercase tracking-tight text-brand-black flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-brand-red" /> Business Details & Merchant Verification Settings
          </h2>
          <p className="text-neutral-500 mt-1">
            Displayed across Contact Us, Footer, Terms, Returns, and Payment Gateway verification pages. Only leave fields blank until verified.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">Legal Business Name</label>
            <input
              type="text"
              value={siteSettings.legalBusinessName}
              onChange={(e) => setSiteSettings({ ...siteSettings, legalBusinessName: e.target.value })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Storefront Brand Name</label>
            <input
              type="text"
              value={siteSettings.brandName}
              onChange={(e) => setSiteSettings({ ...siteSettings, brandName: e.target.value })}
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Official Support Email</label>
            <input
              type="email"
              value={siteSettings.supportEmail}
              onChange={(e) => setSiteSettings({ ...siteSettings, supportEmail: e.target.value })}
              placeholder="e.g. support@yourdomain.com"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Official Support Phone</label>
            <input
              type="text"
              value={siteSettings.supportPhone}
              onChange={(e) => setSiteSettings({ ...siteSettings, supportPhone: e.target.value })}
              placeholder="Business support phone"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">GST Number (Optional)</label>
            <input
              type="text"
              value={siteSettings.gstNumber}
              onChange={(e) => setSiteSettings({ ...siteSettings, gstNumber: e.target.value.toUpperCase() })}
              placeholder="Configure once registered"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Business Registration / Udyam / CIN (Optional)</label>
            <input
              type="text"
              value={siteSettings.businessRegistrationNumber}
              onChange={(e) =>
                setSiteSettings({ ...siteSettings, businessRegistrationNumber: e.target.value })
              }
              placeholder="Configure once registered"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50 font-mono"
            />
          </div>
        </div>

        <div>
          <label className="font-bold uppercase block mb-1">Registered Office / Business Address</label>
          <input
            type="text"
            value={siteSettings.registeredAddress}
            onChange={(e) => setSiteSettings({ ...siteSettings, registeredAddress: e.target.value })}
            placeholder="Official registered business address"
            className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="font-bold uppercase block mb-1">Return Window (Days, blank if unconfigured)</label>
            <input
              type="number"
              min={0}
              value={siteSettings.returnWindowDays ?? ''}
              onChange={(e) =>
                setSiteSettings({
                  ...siteSettings,
                  returnWindowDays: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="e.g. 7"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Cancellation Window (Hours before dispatch)</label>
            <input
              type="number"
              min={0}
              value={siteSettings.cancellationWindowHours ?? ''}
              onChange={(e) =>
                setSiteSettings({
                  ...siteSettings,
                  cancellationWindowHours: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="e.g. 12"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
          <div>
            <label className="font-bold uppercase block mb-1">Refund Processing Timeline</label>
            <input
              type="text"
              value={siteSettings.refundProcessingDays}
              onChange={(e) => setSiteSettings({ ...siteSettings, refundProcessingDays: e.target.value })}
              placeholder="e.g. 5-7 business days"
              className="w-full border border-neutral-300 p-2.5 bg-neutral-50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSavingSite}
          className="btn-black py-2.5 px-6 font-bold uppercase flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSavingSite ? 'Saving Business Details...' : 'Save Business & Policy Settings'}
        </button>
      </form>
    </div>
  );
};
