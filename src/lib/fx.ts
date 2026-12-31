export type SupportedCurrency = 'USD' | 'CNY' | 'EUR' | 'GBP' | 'JPY' | 'CAD' | 'HKD' | 'AUD';

export interface CurrencyOption {
  code: SupportedCurrency;
  symbol: string;
  labelEn: string;
  labelZh: string;
  /** Approximate fallback: how many units of this currency equal 1 USD */
  fallbackPerUsd: number;
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', symbol: '$', labelEn: 'USD ($)', labelZh: '美元 USD ($)', fallbackPerUsd: 1 },
  { code: 'CNY', symbol: '¥', labelEn: 'CNY (¥)', labelZh: '人民币 CNY (¥)', fallbackPerUsd: 7.25 },
  { code: 'EUR', symbol: '€', labelEn: 'EUR (€)', labelZh: '欧元 EUR (€)', fallbackPerUsd: 0.92 },
  { code: 'GBP', symbol: '£', labelEn: 'GBP (£)', labelZh: '英镑 GBP (£)', fallbackPerUsd: 0.78 },
  { code: 'JPY', symbol: '¥', labelEn: 'JPY (¥)', labelZh: '日元 JPY (¥)', fallbackPerUsd: 152 },
  { code: 'CAD', symbol: 'C$', labelEn: 'CAD (C$)', labelZh: '加元 CAD (C$)', fallbackPerUsd: 1.38 },
  { code: 'HKD', symbol: 'HK$', labelEn: 'HKD (HK$)', labelZh: '港币 HKD (HK$)', fallbackPerUsd: 7.8 },
  { code: 'AUD', symbol: 'A$', labelEn: 'AUD (A$)', labelZh: '澳元 AUD (A$)', fallbackPerUsd: 1.54 },
];

export interface FxRateResult {
  currency: SupportedCurrency;
  /** 1 unit of `currency` in USD (e.g. CNY -> ~0.138) */
  toUsd: number;
  /** 1 USD in `currency` (e.g. USD -> ~7.25 CNY) */
  perUsd: number;
  /** Actual ECB/Frankfurter rate date YYYY-MM-DD (or 'fallback') */
  rateDate: string;
  isHistorical: boolean;
  isLive: boolean;
}

const MEMORY_CACHE = new Map<string, FxRateResult>();
const SESSION_PREFIX = 'brickvault_fx_v1_';

export function getCurrencyMeta(code: SupportedCurrency): CurrencyOption {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

function normalizeDateForFx(purchaseDate: string | null | undefined): {
  endpoint: string;
  cacheKeyDate: string;
  isHistorical: boolean;
} {
  if (!purchaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) {
    return { endpoint: 'latest', cacheKeyDate: 'latest', isHistorical: false };
  }
  const today = new Date().toISOString().slice(0, 10);
  // Only query historical ECB rates for past dates from 2000-01-01 onward; today or future -> latest
  if (purchaseDate >= today || purchaseDate < '2000-01-01') {
    return { endpoint: 'latest', cacheKeyDate: 'latest', isHistorical: false };
  }
  return { endpoint: purchaseDate, cacheKeyDate: purchaseDate, isHistorical: true };
}

/**
 * Fetches live or historical purchase-date FX rate from Frankfurter (free, no key, CORS-friendly).
 * Always converts foreign currency -> USD so the canonical purchase ledger stays 100% USD.
 */
export async function fetchUsdFxRate(
  currency: SupportedCurrency,
  purchaseDate?: string | null,
  forceRefresh = false
): Promise<FxRateResult> {
  if (currency === 'USD') {
    return {
      currency: 'USD',
      toUsd: 1,
      perUsd: 1,
      rateDate: new Date().toISOString().slice(0, 10),
      isHistorical: false,
      isLive: true,
    };
  }

  const meta = getCurrencyMeta(currency);
  const { endpoint, cacheKeyDate, isHistorical } = normalizeDateForFx(purchaseDate);
  const key = `${currency}_${cacheKeyDate}`;

  if (!forceRefresh) {
    const mem = MEMORY_CACHE.get(key);
    if (mem) return mem;
    try {
      const raw = sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as FxRateResult;
        if (parsed && parsed.toUsd > 0) {
          MEMORY_CACHE.set(key, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://api.frankfurter.dev/v1/${encodeURIComponent(
      endpoint
    )}?from=${encodeURIComponent(currency)}&to=USD`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as { date?: string; rates?: { USD?: number } };
      const toUsd = data.rates?.USD;
      if (typeof toUsd === 'number' && Number.isFinite(toUsd) && toUsd > 0) {
        const result: FxRateResult = {
          currency,
          toUsd,
          perUsd: 1 / toUsd,
          rateDate: data.date || cacheKeyDate,
          isHistorical,
          isLive: true,
        };
        MEMORY_CACHE.set(key, result);
        try {
          sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify(result));
        } catch {
          // Ignore quota issues
        }
        return result;
      }
    }
  } catch {
    // Fall through to clean fallback rate
  }

  return {
    currency,
    toUsd: 1 / meta.fallbackPerUsd,
    perUsd: meta.fallbackPerUsd,
    rateDate: 'fallback',
    isHistorical: false,
    isLive: false,
  };
}

export function convertForeignToUsd(foreignAmount: number, fx: FxRateResult): number {
  if (!Number.isFinite(foreignAmount) || foreignAmount <= 0) return 0;
  return Math.round(foreignAmount * fx.toUsd * 100) / 100;
}

/**
 * Cleanly appends or updates an original foreign currency audit tag inside notes, e.g.:
 * `[Paid ¥1,999 CNY @ 7.22]` without duplicating previous tags.
 */
export function mergeOriginalCurrencyNote(
  existingNotes: string,
  currency: SupportedCurrency,
  foreignAmount: number,
  perUsdRate: number
): string {
  if (currency === 'USD' || !Number.isFinite(foreignAmount) || foreignAmount <= 0) {
    return existingNotes;
  }
  const meta = getCurrencyMeta(currency);
  const formattedAmt =
    currency === 'JPY'
      ? Math.round(foreignAmount).toLocaleString('en-US')
      : foreignAmount.toLocaleString('en-US', {
          minimumFractionDigits: foreignAmount % 1 === 0 ? 0 : 2,
          maximumFractionDigits: 2,
        });
  const tag = `[Orig: ${meta.symbol}${formattedAmt} ${currency} @ ${perUsdRate.toFixed(2)}]`;
  const cleaned = existingNotes.replace(/\s*\[Orig:\s*[^\]]+\]\s*/g, ' ').trim();
  return cleaned ? `${cleaned} ${tag}` : tag;
}
