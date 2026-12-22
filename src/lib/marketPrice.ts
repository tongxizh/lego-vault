import { normalizeSetNumber } from './marketLinks';

export interface MarketPriceLookupResult {
  set_number: string;
  market_price_new: number | null;
  market_price_used: number | null;
  retail_price_usd: number | null;
  retired: boolean | null;
  fx_gbp_usd: number;
  sources: {
    new: string | null;
    used: string | null;
  };
  price_source: string;
  brickowl_configured: boolean;
}

/**
 * Fetches live New (BrickVault) + Used (Brick Owl GBP->USD) market prices
 * via the secure Vercel Serverless endpoint /api/market-price.
 */
export async function fetchLiveMarketPrice(rawSetNumber: string): Promise<MarketPriceLookupResult> {
  const { base } = normalizeSetNumber(rawSetNumber);
  if (!base) {
    throw new Error('Please enter a valid LEGO set number first.');
  }

  const res = await fetch(`/api/market-price?set=${encodeURIComponent(base)}`);
  const contentType = res.headers.get('content-type') || '';

  if (!contentType.includes('application/json')) {
    throw new Error(
      'Live price refresh runs via Vercel serverless API (/api/market-price). Please test on your Vercel URL or run "vercel dev".'
    );
  }

  const body = (await res.json()) as MarketPriceLookupResult & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || `Market price lookup failed (HTTP ${res.status}).`);
  }

  return body;
}
