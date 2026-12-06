'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '@/lib/apiClient';
import { isValidIndianPincode, normalizePincode } from '@/lib/geo';
import { useStore } from '@/context/StoreContext';
import {
  CourierCode,
  DeliveryPincode,
  DeliveryProvider,
  PincodeVerificationStatus,
  ShippingSettings,
} from '@/types';
import {
  Truck,
  Save,
  Plus,
  Trash2,
  Upload,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Download,
} from 'lucide-react';

const STATUS_LABELS: Record<PincodeVerificationStatus, string> = {
  verified_available: 'Verified Available',
  not_serviceable: 'Not Serviceable',
  not_verified: 'Availability Not Verified',
};

const COURIER_CODES: CourierCode[] = ['st_courier', 'professional_courier', 'india_post'];

interface Props {
  onConfigUpdated?: () => void;
}

export const AdminShippingManager: React.FC<Props> = ({ onConfigUpdated }) => {
  const { showToast, refreshDeliveryConfig } = useStore();

  const [providers, setProviders] = useState<DeliveryProvider[]>([]);
  const [settings, setSettings] = useState<ShippingSettings | null>(null);
  const [pincodes, setPincodes] = useState<DeliveryPincode[]>([]);
  const [pinSearch, setPinSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [serviceRoleConfigured, setServiceRoleConfigured] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);

  // Save indicators
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [savingRules, setSavingRules] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  // Single PIN add/edit state
  const [pinInput, setPinInput] = useState('');
  const [pinCity, setPinCity] = useState('');
  const [pinState, setPinState] = useState('');
  const [pinActive, setPinActive] = useState(true);
  const [pinMatrix, setPinMatrix] = useState<
    Record<
      CourierCode,
      { verificationStatus: PincodeVerificationStatus; shippingCharge: string; estimatedDays: string }
    >
  >({
    st_courier: { verificationStatus: 'verified_available', shippingCharge: '', estimatedDays: '' },
    professional_courier: { verificationStatus: 'verified_available', shippingCharge: '', estimatedDays: '' },
    india_post: { verificationStatus: 'verified_available', shippingCharge: '', estimatedDays: '' },
  });

  // Bulk CSV text
  const [csvText, setCsvText] = useState('');
  const [csvImportResult, setCsvImportResult] = useState<string>('');

  const loadAll = useCallback(
    async (query = '') => {
      setIsLoading(true);
      try {
        const [provRes, setRes, pinRes] = await Promise.all([
          apiRequest<{
            providers: DeliveryProvider[];
            migrationRequired?: boolean;
            serviceRoleConfigured?: boolean;
          }>('/api/admin/delivery/providers'),
          apiRequest<{
            settings: ShippingSettings;
            migrationRequired?: boolean;
            serviceRoleConfigured?: boolean;
          }>('/api/admin/delivery/settings'),
          apiRequest<{
            pincodes: DeliveryPincode[];
            migrationRequired?: boolean;
            serviceRoleConfigured?: boolean;
          }>(`/api/admin/delivery/pincodes?q=${encodeURIComponent(query)}`),
        ]);

        if (provRes.ok) {
          setProviders(provRes.data.providers || []);
          if (provRes.data.migrationRequired) setMigrationRequired(true);
          if (provRes.data.serviceRoleConfigured === false) setServiceRoleConfigured(false);
        }
        if (setRes.ok && setRes.data.settings) {
          setSettings(setRes.data.settings);
          if (setRes.data.migrationRequired) setMigrationRequired(true);
          if (setRes.data.serviceRoleConfigured === false) setServiceRoleConfigured(false);
        }
        if (pinRes.ok) {
          setPincodes(pinRes.data.pincodes || []);
          if (pinRes.data.migrationRequired) setMigrationRequired(true);
          if (pinRes.data.serviceRoleConfigured === false) setServiceRoleConfigured(false);
        }
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadAll('');
  }, [loadAll]);

  const handleProviderFieldChange = (code: CourierCode, patch: Partial<DeliveryProvider>) => {
    setProviders((prev) => prev.map((p) => (p.code === code ? { ...p, ...patch } : p)));
  };

  const handleSaveProvider = async (provider: DeliveryProvider) => {
    setSavingProvider(provider.code);
    try {
      const res = await apiRequest<{ providers: DeliveryProvider[] }>('/api/admin/delivery/providers', {
        method: 'PUT',
        body: JSON.stringify(provider),
      });
      if (!res.ok) {
        showToast(res.data.error || 'Failed to save courier provider', 'error');
        return;
      }
      setProviders(res.data.providers);
      await refreshDeliveryConfig();
      onConfigUpdated?.();
      showToast(`${provider.displayName} configuration saved`, 'success');
    } finally {
      setSavingProvider(null);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingRules(true);
    try {
      const res = await apiRequest<{ settings: ShippingSettings }>('/api/admin/delivery/settings', {
        method: 'PUT',
        body: JSON.stringify({ shippingSettings: settings }),
      });
      if (!res.ok) {
        showToast(res.data.error || 'Failed to save shipping rules', 'error');
        return;
      }
      setSettings(res.data.settings);
      await refreshDeliveryConfig();
      onConfigUpdated?.();
      showToast('Free shipping and delivery rules updated', 'success');
    } finally {
      setSavingRules(false);
    }
  };

  const handleToggleApplicableMethod = (code: CourierCode) => {
    if (!settings) return;
    const exists = settings.applicableMethods.includes(code);
    const next = exists
      ? settings.applicableMethods.filter((m) => m !== code)
      : [...settings.applicableMethods, code];
    setSettings({ ...settings, applicableMethods: next });
  };

  const handleSavePincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = normalizePincode(pinInput);
    if (!isValidIndianPincode(cleanPin)) {
      showToast('Enter a valid 6-digit Indian PIN code (first digit 1-9)', 'error');
      return;
    }

    setSavingPin(true);
    try {
      const couriersPayload: Record<string, any> = {};
      COURIER_CODES.forEach((code) => {
        const entry = pinMatrix[code];
        couriersPayload[code] = {
          verificationStatus: entry.verificationStatus,
          shippingCharge: entry.shippingCharge.trim() ? Number(entry.shippingCharge) : null,
          estimatedDays: entry.estimatedDays.trim() || null,
        };
      });

      const res = await apiRequest('/api/admin/delivery/pincodes', {
        method: 'POST',
        body: JSON.stringify({
          pincode: cleanPin,
          city: pinCity.trim(),
          state: pinState.trim(),
          isActive: pinActive,
          couriers: couriersPayload,
        }),
      });

      if (!res.ok) {
        showToast(res.data.error || 'Failed to save PIN code', 'error');
        return;
      }

      showToast(`PIN code ${cleanPin} saved`, 'success');
      setPinInput('');
      setPinCity('');
      setPinState('');
      await loadAll(pinSearch);
    } finally {
      setSavingPin(false);
    }
  };

  const handleEditExistingPin = (pinRow: DeliveryPincode) => {
    setPinInput(pinRow.pincode);
    setPinCity(pinRow.city);
    setPinState(pinRow.state);
    setPinActive(pinRow.isActive);
    const nextMatrix = { ...pinMatrix };
    COURIER_CODES.forEach((code) => {
      const found = pinRow.availability?.find((a) => a.providerCode === code);
      nextMatrix[code] = {
        verificationStatus: found?.verificationStatus ?? 'not_verified',
        shippingCharge: found?.shippingCharge != null ? String(found.shippingCharge) : '',
        estimatedDays: found?.estimatedDays || '',
      };
    });
    setPinMatrix(nextMatrix);
  };

  const handleTogglePinActive = async (pinRow: DeliveryPincode) => {
    const res = await apiRequest('/api/admin/delivery/pincodes', {
      method: 'PATCH',
      body: JSON.stringify({ id: pinRow.id, isActive: !pinRow.isActive }),
    });
    if (!res.ok) {
      showToast(res.data.error || 'Failed to toggle PIN status', 'error');
      return;
    }
    setPincodes((prev) => prev.map((p) => (p.id === pinRow.id ? { ...p, isActive: !p.isActive } : p)));
    showToast(`PIN ${pinRow.pincode} ${!pinRow.isActive ? 'enabled' : 'disabled'}`, 'info');
  };

  const handleDeletePin = async (pinRow: DeliveryPincode) => {
    const res = await apiRequest(`/api/admin/delivery/pincodes?id=${encodeURIComponent(pinRow.id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      showToast(res.data.error || 'Failed to delete PIN code', 'error');
      return;
    }
    setPincodes((prev) => prev.filter((p) => p.id !== pinRow.id));
    showToast(`PIN ${pinRow.pincode} removed`, 'info');
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) {
      showToast('Paste CSV content or choose a CSV file first', 'error');
      return;
    }
    setImportingCsv(true);
    setCsvImportResult('');
    try {
      const res = await apiRequest<{ importedCount: number; skippedCount: number; errors: Array<{ line: number; message: string }> }>(
        '/api/admin/delivery/pincodes',
        {
          method: 'POST',
          body: JSON.stringify({ csvText }),
        }
      );
      if (!res.ok) {
        showToast(res.data.error || 'CSV import failed', 'error');
        return;
      }
      setCsvImportResult(
        `Imported ${res.data.importedCount} PIN code(s). Skipped ${res.data.skippedCount} invalid row(s).`
      );
      showToast(`Imported ${res.data.importedCount} PIN codes`, 'success');
      await loadAll(pinSearch);
    } finally {
      setImportingCsv(false);
    }
  };

  const downloadSampleCsv = () => {
    const sample = [
      'pincode,city,state,is_active,st_courier_status,st_courier_charge,professional_courier_status,professional_courier_charge,india_post_status,india_post_charge',
      '600001,Chennai,Tamil Nadu,true,verified_available,,verified_available,,verified_available,60',
      '641001,Coimbatore,Tamil Nadu,true,verified_available,80,not_serviceable,,verified_available,60',
      '400001,Mumbai,Maharashtra,true,not_verified,,verified_available,120,verified_available,65',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-pincodes.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="bg-white p-10 border border-neutral-200 flex items-center justify-center gap-2 text-xs font-bold uppercase text-neutral-500">
        <Loader2 className="w-4 h-4 animate-spin text-brand-red" /> Loading Shipping Configuration...
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {(!serviceRoleConfigured || migrationRequired) && (
        <div className="p-4 bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
          <p className="font-bold uppercase flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-700" /> Server Setup Required Before Saving Changes
          </p>
          {migrationRequired && (
            <p>
              Apply the SQL files in <code>supabase/migrations/</code> to your Supabase project so delivery, PIN-code, and shipment tables exist.
            </p>
          )}
          {!serviceRoleConfigured && (
            <p>
              Add <code>SUPABASE_SECRET_KEY</code> (or <code>SUPABASE_SERVICE_ROLE_KEY</code>) to <code>.env.local</code> and Cloudflare Worker runtime secrets to enable admin server writes.
            </p>
          )}
        </div>
      )}

      {/* 1. COURIER PROVIDERS */}
      <div className="bg-white p-6 border border-neutral-200 shadow-sm space-y-6">
        <div className="border-b border-neutral-200 pb-3">
          <h2 className="text-base font-black uppercase tracking-tight text-brand-black flex items-center gap-2">
            <Truck className="w-5 h-5 text-brand-red" /> Courier Providers (Manual Booking Only)
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Configure ST Courier, Professional Courier, and India Post independently. Customers see verified couriers for their PIN code and shipments are booked manually by your team.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {providers.map((provider) => (
            <div key={provider.code} className="border border-neutral-200 p-5 bg-neutral-50/70 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
                <div>
                  <span className="font-black uppercase text-brand-black block">{provider.name}</span>
                  <span className="text-[10px] font-mono text-neutral-400">{provider.code}</span>
                </div>
                <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provider.isEnabled}
                    onChange={(e) => handleProviderFieldChange(provider.code, { isEnabled: e.target.checked })}
                    className="accent-brand-red"
                  />
                  <span>{provider.isEnabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">Display Name</label>
                <input
                  type="text"
                  value={provider.displayName}
                  onChange={(e) => handleProviderFieldChange(provider.code, { displayName: e.target.value })}
                  className="w-full border border-neutral-300 p-2 bg-white"
                />
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">Default Shipping Charge (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={provider.defaultShippingCharge}
                  onChange={(e) =>
                    handleProviderFieldChange(provider.code, {
                      defaultShippingCharge: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full border border-neutral-300 p-2 bg-white font-bold"
                />
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">Customer Description</label>
                <textarea
                  rows={2}
                  value={provider.description}
                  onChange={(e) => handleProviderFieldChange(provider.code, { description: e.target.value })}
                  className="w-full border border-neutral-300 p-2 bg-white"
                />
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">Official Tracking Website</label>
                <input
                  type="url"
                  value={provider.officialTrackingPage || ''}
                  onChange={(e) =>
                    handleProviderFieldChange(provider.code, { officialTrackingPage: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full border border-neutral-300 p-2 bg-white font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">
                  Tracking URL Template <span className="font-normal text-neutral-400">(optional {'{tracking_number}'})</span>
                </label>
                <input
                  type="text"
                  value={provider.trackingUrlTemplate || ''}
                  onChange={(e) =>
                    handleProviderFieldChange(provider.code, { trackingUrlTemplate: e.target.value })
                  }
                  placeholder="Leave blank if courier requires captcha/manual entry"
                  className="w-full border border-neutral-300 p-2 bg-white font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="font-bold uppercase block mb-1">Internal Admin Notes</label>
                <textarea
                  rows={2}
                  value={provider.adminNotes || ''}
                  onChange={(e) => handleProviderFieldChange(provider.code, { adminNotes: e.target.value })}
                  placeholder="Branch contact, cutoff timing, rate card notes..."
                  className="w-full border border-neutral-300 p-2 bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSaveProvider(provider)}
                disabled={savingProvider === provider.code}
                className="w-full btn-black py-2.5 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingProvider === provider.code ? 'Saving...' : `Save ${provider.name}`}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 2. FREE SHIPPING RULES */}
      {settings && (
        <form onSubmit={handleSaveRules} className="bg-white p-6 border border-neutral-200 shadow-sm space-y-5 text-xs">
          <div className="border-b border-neutral-200 pb-3">
            <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
              Free Shipping & Delivery Rules
            </h2>
            <p className="text-neutral-500 mt-1">
              Default: orders strictly above ₹1,000 receive free courier shipping; the store still absorbs courier booking charges when dispatched.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="flex items-center gap-2 p-3 border border-neutral-200 bg-neutral-50 cursor-pointer font-bold">
              <input
                type="checkbox"
                checked={settings.freeShippingEnabled}
                onChange={(e) => setSettings({ ...settings, freeShippingEnabled: e.target.checked })}
                className="accent-brand-red"
              />
              <span>Enable Free Courier Shipping Rule</span>
            </label>

            <div>
              <label className="font-bold uppercase block mb-1">Minimum Order Threshold (₹)</label>
              <input
                type="number"
                min={0}
                step="1"
                value={settings.freeShippingThreshold}
                onChange={(e) =>
                  setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) || 0 })
                }
                className="w-full border border-neutral-300 p-2 bg-neutral-50 font-bold"
              />
            </div>

            <div>
              <label className="font-bold uppercase block mb-1">Threshold Operator</label>
              <select
                value={settings.thresholdOperator}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thresholdOperator: e.target.value === 'gte' ? 'gte' : 'gt',
                  })
                }
                className="w-full border border-neutral-300 p-2 bg-neutral-50 font-bold"
              >
                <option value="gt">Greater than (&gt; ₹{settings.freeShippingThreshold})</option>
                <option value="gte">Greater than or equal (&gt;= ₹{settings.freeShippingThreshold})</option>
              </select>
            </div>
          </div>

          <div>
            <span className="font-bold uppercase block mb-2">Applicable Courier Methods for Free Shipping:</span>
            <div className="flex flex-wrap gap-3">
              {providers.map((p) => (
                <label key={p.code} className="flex items-center gap-2 border border-neutral-300 px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.applicableMethods.includes(p.code)}
                    onChange={() => handleToggleApplicableMethod(p.code)}
                    className="accent-brand-red"
                  />
                  <span className="font-semibold">{p.displayName}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingRules}
            className="btn-red py-2.5 px-6 text-xs font-bold uppercase flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingRules ? 'Saving Rules...' : 'Save Shipping Rules'}
          </button>
        </form>
      )}

      {/* 3. PIN CODE SERVICEABILITY DATABASE & CSV IMPORT */}
      <div className="bg-white p-6 border border-neutral-200 shadow-sm space-y-6 text-xs">
        <div className="border-b border-neutral-200 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black uppercase tracking-tight text-brand-black">
              PIN Code Serviceability Matrix ({pincodes.length})
            </h2>
            <p className="text-neutral-500 mt-0.5">
              Never assume a courier serves every PIN code. Explicitly set Verified Available, Not Serviceable, or Availability Not Verified per provider.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="btn-outline px-3 py-2 text-[11px] font-bold uppercase flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Sample CSV
          </button>
        </div>

        {/* Single PIN Add / Edit Form */}
        <form onSubmit={handleSavePincode} className="p-4 border border-neutral-200 bg-neutral-50 space-y-4">
          <h3 className="font-black uppercase text-brand-black flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-brand-red" /> Add or Update Single PIN Code
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="font-bold uppercase block mb-1">6-Digit PIN Code *</label>
              <input
                type="text"
                required
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(normalizePincode(e.target.value))}
                placeholder="600001"
                className="w-full border border-neutral-300 p-2 bg-white font-mono"
              />
            </div>
            <div>
              <label className="font-bold uppercase block mb-1">City</label>
              <input
                type="text"
                value={pinCity}
                onChange={(e) => setPinCity(e.target.value)}
                placeholder="Chennai"
                className="w-full border border-neutral-300 p-2 bg-white"
              />
            </div>
            <div>
              <label className="font-bold uppercase block mb-1">State</label>
              <input
                type="text"
                value={pinState}
                onChange={(e) => setPinState(e.target.value)}
                placeholder="Tamil Nadu"
                className="w-full border border-neutral-300 p-2 bg-white"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 cursor-pointer font-bold">
              <input
                type="checkbox"
                checked={pinActive}
                onChange={(e) => setPinActive(e.target.checked)}
                className="accent-brand-red"
              />
              <span>PIN Active for Delivery</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {COURIER_CODES.map((code) => {
              const provLabel = providers.find((p) => p.code === code)?.name || code;
              const entry = pinMatrix[code];
              return (
                <div key={code} className="p-3 border border-neutral-200 bg-white space-y-2">
                  <span className="font-black uppercase text-brand-black block">{provLabel}</span>
                  <div>
                    <label className="text-[11px] font-bold block mb-1">Serviceability Status</label>
                    <select
                      value={entry.verificationStatus}
                      onChange={(e) =>
                        setPinMatrix((prev) => ({
                          ...prev,
                          [code]: {
                            ...prev[code],
                            verificationStatus: e.target.value as PincodeVerificationStatus,
                          },
                        }))
                      }
                      className="w-full border border-neutral-300 p-1.5 bg-neutral-50 font-semibold"
                    >
                      <option value="verified_available">Verified Available</option>
                      <option value="not_serviceable">Not Serviceable</option>
                      <option value="not_verified">Availability Not Verified</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold block mb-1">Override ₹</label>
                      <input
                        type="number"
                        min={0}
                        value={entry.shippingCharge}
                        onChange={(e) =>
                          setPinMatrix((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], shippingCharge: e.target.value },
                          }))
                        }
                        placeholder="Default"
                        className="w-full border border-neutral-300 p-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold block mb-1">ETA Text</label>
                      <input
                        type="text"
                        value={entry.estimatedDays}
                        onChange={(e) =>
                          setPinMatrix((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], estimatedDays: e.target.value },
                          }))
                        }
                        placeholder="e.g. 2-4 days"
                        className="w-full border border-neutral-300 p-1.5"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={savingPin}
            className="btn-red py-2.5 px-6 font-bold uppercase flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingPin ? 'Saving PIN Code...' : 'Save PIN Code & Courier Matrix'}
          </button>
        </form>

        {/* Bulk CSV Upload */}
        <div className="p-4 border border-neutral-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase text-brand-black flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-brand-red" /> Bulk Upload PIN Codes via CSV
            </span>
            <label className="btn-outline px-3 py-1.5 text-[11px] font-bold uppercase cursor-pointer">
              Select .CSV File
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFileChange} className="hidden" />
            </label>
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows here or load a .csv file above..."
            className="w-full border border-neutral-300 p-2.5 font-mono text-[11px] bg-neutral-50"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleImportCsv}
              disabled={importingCsv}
              className="btn-black px-5 py-2 font-bold uppercase disabled:opacity-50"
            >
              {importingCsv ? 'Importing CSV...' : 'Import PIN Codes'}
            </button>
            {csvImportResult && (
              <span className="text-green-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> {csvImportResult}
              </span>
            )}
          </div>
        </div>

        {/* Search & Existing PIN Codes Table */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={pinSearch}
                onChange={(e) => {
                  setPinSearch(e.target.value);
                  loadAll(e.target.value);
                }}
                placeholder="Search PIN code, city, or state..."
                className="w-full border border-neutral-300 pl-9 pr-3 py-2 bg-neutral-50"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-neutral-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  <th className="p-3">PIN Code</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">ST Courier</th>
                  <th className="p-3">Professional Courier</th>
                  <th className="p-3">India Post</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {pincodes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-neutral-400">
                      No PIN codes configured yet. Add one above or import a CSV.
                    </td>
                  </tr>
                ) : (
                  pincodes.map((row) => (
                    <tr key={row.id} className="hover:bg-neutral-50">
                      <td className="p-3 font-mono font-bold text-brand-black">{row.pincode}</td>
                      <td className="p-3 text-neutral-700">
                        {[row.city, row.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleTogglePinActive(row)}
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                            row.isActive ? 'bg-green-100 text-green-800' : 'bg-neutral-200 text-neutral-600'
                          }`}
                        >
                          {row.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      {COURIER_CODES.map((code) => {
                        const av = row.availability?.find((a) => a.providerCode === code);
                        const st = av?.verificationStatus || 'not_verified';
                        return (
                          <td key={code} className="p-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase inline-block ${
                                st === 'verified_available'
                                  ? 'bg-green-100 text-green-800'
                                  : st === 'not_serviceable'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {STATUS_LABELS[st]}
                            </span>
                            {av?.shippingCharge != null && (
                              <span className="text-[10px] text-neutral-500 block mt-0.5">
                                ₹{av.shippingCharge}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="p-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleEditExistingPin(row)}
                          className="text-brand-black hover:text-brand-red font-bold uppercase text-[11px]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePin(row)}
                          className="text-neutral-400 hover:text-brand-red p-1 align-middle"
                          title="Delete PIN Code"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
