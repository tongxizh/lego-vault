import type { RebrickableLookupResult } from '../types';
import { normalizeSetNumber } from './marketLinks';

const REBRICKABLE_KEY_STORAGE = 'brickvault_rebrickable_key';

export function getRebrickableApiKey(): string {
  const local = localStorage.getItem(REBRICKABLE_KEY_STORAGE)?.trim();
  if (local) return local;
  return (import.meta.env.VITE_REBRICKABLE_API_KEY as string | undefined)?.trim() || '';
}

export function setRebrickableApiKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    localStorage.setItem(REBRICKABLE_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(REBRICKABLE_KEY_STORAGE);
  }
}

/**
 * Fetches official LEGO set metadata (name, pieces, year, theme, box art).
 * 1. First tries the secure Vercel Serverless proxy (/api/rebrickable) so the key
 *    lives safely on the server and is never lost when mobile Safari clears storage.
 * 2. Falls back to the browser-saved key (Settings) or VITE_REBRICKABLE_API_KEY.
 */
export async function lookupSetOnRebrickable(rawSetNumber: string): Promise<RebrickableLookupResult> {
  const { base, catalog } = normalizeSetNumber(rawSetNumber);
  if (!base) {
    throw new Error('Please enter a valid LEGO set number (e.g., 10316).');
  }

  // 1. Try server-side proxy first (v=2 busts any pre-MSRP 7-day edge cache)
  try {
    const proxyRes = await fetch(`/api/rebrickable?set=${encodeURIComponent(catalog)}&v=2`);
    const contentType = proxyRes.headers.get('content-type') || '';
    if (proxyRes.ok && contentType.includes('application/json')) {
      return (await proxyRes.json()) as RebrickableLookupResult;
    }
    // If the proxy explicitly says set was not found (404 JSON), surface that directly
    if (proxyRes.status === 404 && contentType.includes('application/json')) {
      const errBody = (await proxyRes.json()) as { error?: string };
      if (errBody.error) throw new Error(errBody.error);
    }
    // Otherwise (501 NOT_CONFIGURED, local Vite dev HTML 404, etc.) fall back to client key
  } catch (err) {
    if (err instanceof Error && err.message.includes('was not found on Rebrickable')) {
      throw err;
    }
  }

  // 2. Client-side fallback using key from Settings or .env.local
  const apiKey = getRebrickableApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  // Pass API key via query parameter (no custom headers) to avoid browser CORS preflight blocks
  const keyParam = `key=${encodeURIComponent(apiKey)}`;

  const setRes = await fetch(
    `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(catalog)}/?${keyParam}`
  );

  if (setRes.status === 401 || setRes.status === 403) {
    throw new Error('Invalid Rebrickable API key. Please check Settings.');
  }
  if (setRes.status === 404) {
    throw new Error(`Set "${catalog}" was not found on Rebrickable.`);
  }
  if (!setRes.ok) {
    throw new Error(`Rebrickable API error (HTTP ${setRes.status}).`);
  }

  const setData = (await setRes.json()) as {
    set_num: string;
    name: string;
    year: number;
    theme_id: number;
    num_parts: number;
    set_img_url: string | null;
  };

  let themeName = 'Other';
  if (setData.theme_id) {
    try {
      const themeRes = await fetch(
        `https://rebrickable.com/api/v3/lego/themes/${setData.theme_id}/?${keyParam}`
      );
      if (themeRes.ok) {
        const themeData = (await themeRes.json()) as { name?: string };
        if (themeData.name) themeName = themeData.name;
      }
    } catch {
      // Non-blocking fallback
    }
  }

  // Also try fetching Official US MSRP via /api/market-price (works on Vercel even without server REBRICKABLE_API_KEY)
  let retailPriceUsd: number | null = null;
  try {
    const mpRes = await fetch(`/api/market-price?set=${encodeURIComponent(base)}`);
    const ct = mpRes.headers.get('content-type') || '';
    if (mpRes.ok && ct.includes('application/json')) {
      const mpData = (await mpRes.json()) as { retail_price_usd?: number | null };
      if (typeof mpData.retail_price_usd === 'number' && mpData.retail_price_usd > 0) {
        retailPriceUsd = mpData.retail_price_usd;
      }
    }
  } catch {
    // Non-blocking fallback
  }

  return {
    set_number: base,
    name: setData.name || '',
    release_year: setData.year || null,
    pieces: setData.num_parts || null,
    theme: themeName,
    image_url: setData.set_img_url || '',
    retail_price_usd: retailPriceUsd,
  };
}
