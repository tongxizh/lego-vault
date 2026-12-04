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
 * Fetches official LEGO set metadata (name, pieces, year, theme, box art)
 * using the free Rebrickable v3 API.
 */
export async function lookupSetOnRebrickable(rawSetNumber: string): Promise<RebrickableLookupResult> {
  const apiKey = getRebrickableApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const { base, catalog } = normalizeSetNumber(rawSetNumber);
  if (!base) {
    throw new Error('Please enter a valid LEGO set number (e.g., 10316).');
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

  return {
    set_number: base,
    name: setData.name || '',
    release_year: setData.year || null,
    pieces: setData.num_parts || null,
    theme: themeName,
    image_url: setData.set_img_url || '',
  };
}
