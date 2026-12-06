import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * Reads a server runtime environment variable safely across both Node.js
 * (`process.env`) and Cloudflare Workers (`getCloudflareContext().env`).
 */
export function getServerEnv(key: string): string {
  const fromProcess = typeof process !== 'undefined' && process.env ? process.env[key] : undefined;
  if (typeof fromProcess === 'string' && fromProcess.trim()) {
    return fromProcess.trim();
  }

  try {
    const ctx = getCloudflareContext({ async: false });
    const cfEnv = ctx?.env as Record<string, unknown> | undefined;
    const val = cfEnv?.[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  } catch {
    // Outside a Cloudflare Worker request context (e.g., local Next dev or build)
  }

  return '';
}

export function getFirstServerEnv(keys: string[], fallback = ''): string {
  for (const key of keys) {
    const value = getServerEnv(key);
    if (value) return value;
  }
  return fallback;
}
