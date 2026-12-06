'use client';

let cashfreeScriptPromise: Promise<boolean> | null = null;

/** Load Cashfree Web SDK v3 once and resolve true when window.Cashfree is ready. */
export function loadCashfreeSdk(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).Cashfree) return Promise.resolve(true);
  if (cashfreeScriptPromise) return cashfreeScriptPromise;

  cashfreeScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).Cashfree)), {
        once: true,
      });
      existing.addEventListener('error', () => {
        cashfreeScriptPromise = null;
        resolve(false);
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Cashfree));
    script.onerror = () => {
      cashfreeScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return cashfreeScriptPromise;
}

/** Open Cashfree Checkout modal using the exact gateway environment returned by the server. */
export async function openCashfreeModalCheckout(params: {
  paymentSessionId: string;
  environment?: string;
}): Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown }> {
  const loaded = await loadCashfreeSdk();
  if (!loaded || !(window as any).Cashfree) {
    throw new Error('Could not load Cashfree checkout SDK.');
  }
  const sdkMode = params.environment === 'production' ? 'production' : 'sandbox';
  const cashfree = (window as any).Cashfree({ mode: sdkMode });
  return cashfree.checkout({
    paymentSessionId: params.paymentSessionId,
    redirectTarget: '_modal',
  });
}
