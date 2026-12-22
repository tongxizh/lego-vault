/**
 * Vercel Serverless Function: GET /api/market-price?set=10251
 *
 * Combines two free sources (no scraping, no paid tier):
 *   1. brickvault.app MCP (public JSON-RPC, USD) -> Primary New/Sealed market value + MSRP
 *   2. Brick Owl Official API (catalog/id_lookup + catalog/price_history, GBP -> USD via Frankfurter)
 *      -> Primary Used 6m/2yr sold average + fallback New market value
 *
 * Keeps BRICKOWL_API_KEY safely on the server (never exposed to browser JS).
 */

interface Req {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

let cachedFxRate: { rate: number; fetchedAt: number } | null = null;
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FALLBACK_GBP_USD = 1.28;

async function getGbpToUsdRate(): Promise<{ rate: number; live: boolean }> {
  const now = Date.now();
  if (cachedFxRate && now - cachedFxRate.fetchedAt < FX_TTL_MS) {
    return { rate: cachedFxRate.rate, live: true };
  }
  try {
    const resp = await fetch('https://api.frankfurter.dev/v1/latest?from=GBP&to=USD', {
      headers: { 'User-Agent': 'LegoVaultPersonal/1.0' },
    });
    if (resp.ok) {
      const data = (await resp.json()) as { rates?: { USD?: number } };
      const rate = data.rates?.USD;
      if (typeof rate === 'number' && rate > 0.5 && rate < 3) {
        cachedFxRate = { rate, fetchedAt: now };
        return { rate, live: true };
      }
    }
  } catch {
    // Fallback below
  }
  return { rate: cachedFxRate?.rate ?? FALLBACK_GBP_USD, live: false };
}

interface BrickVaultResult {
  current_value_usd: number | null;
  retail_price_usd: number | null;
  retired: boolean | null;
  url: string | null;
}

async function fetchBrickVaultMcp(baseSetNo: string): Promise<BrickVaultResult | null> {
  try {
    const resp = await fetch('https://brickvault.app/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'User-Agent': 'LegoVaultPersonal/1.0',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'get_lego_set',
          arguments: { set_number: baseSetNo },
        },
      }),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      result?: {
        isError?: boolean;
        structuredContent?: {
          current_value_usd?: number | null;
          retail_price_usd?: number | null;
          availability?: string | null;
          url?: string | null;
        };
      };
    };
    if (json.result?.isError || !json.result?.structuredContent) return null;
    const sc = json.result.structuredContent;
    const cur =
      typeof sc.current_value_usd === 'number' && sc.current_value_usd > 0
        ? Math.round(sc.current_value_usd * 100) / 100
        : null;
    const msrp =
      typeof sc.retail_price_usd === 'number' && sc.retail_price_usd > 0
        ? Math.round(sc.retail_price_usd * 100) / 100
        : null;

    return {
      current_value_usd: cur,
      retail_price_usd: msrp,
      retired: sc.availability ? sc.availability.toLowerCase() === 'retired' : null,
      url: sc.url || null,
    };
  } catch {
    return null;
  }
}

interface BrickOwlResult {
  boid: string;
  new_gbp: number | null;
  new_basis: string | null;
  used_gbp: number | null;
  used_basis: string | null;
}

function parsePositive(val: unknown): number | null {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function fetchBrickOwlPrices(catalogSetNo: string): Promise<BrickOwlResult | null> {
  const apiKey = process.env.BRICKOWL_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const hdr = { 'User-Agent': 'LegoVaultPersonal/1.0' };
    const idUrl = `https://api.brickowl.com/v1/catalog/id_lookup?key=${encodeURIComponent(
      apiKey
    )}&id=${encodeURIComponent(catalogSetNo)}&type=Set&id_type=set_number`;
    const idRes = await fetch(idUrl, { headers: hdr });
    if (!idRes.ok) return null;
    const idData = (await idRes.json()) as { boids?: string[] };
    const boid = idData.boids?.[0];
    if (!boid) return null;

    const phUrl = `https://api.brickowl.com/v1/catalog/price_history?key=${encodeURIComponent(
      apiKey
    )}&boid=${encodeURIComponent(boid)}`;
    const phRes = await fetch(phUrl, { headers: hdr });
    if (!phRes.ok) return null;
    const ph = (await phRes.json()) as Record<string, unknown>;

    // Pick best available sold average, then current asking average as fallback
    const newCandidates: [unknown, string][] = [
      [ph['6months_qty_average_new'] ?? ph['6months_average_new'], '6m sold'],
      [ph['2year_qty_average_new'] ?? ph['2year_average_new'], '2y sold'],
      [ph['current_average_new'], 'current avg'],
    ];
    let newGbp: number | null = null;
    let newBasis: string | null = null;
    for (const [val, label] of newCandidates) {
      const p = parsePositive(val);
      if (p != null) {
        newGbp = p;
        newBasis = label;
        break;
      }
    }

    const usedCandidates: [unknown, string][] = [
      [ph['6months_qty_average_used'] ?? ph['6months_average_used'], '6m sold'],
      [ph['2year_qty_average_used'] ?? ph['2year_average_used'], '2y sold'],
      [ph['current_average_used'], 'current avg'],
    ];
    let usedGbp: number | null = null;
    let usedBasis: string | null = null;
    for (const [val, label] of usedCandidates) {
      const p = parsePositive(val);
      if (p != null) {
        usedGbp = p;
        usedBasis = label;
        break;
      }
    }

    return {
      boid,
      new_gbp: newGbp,
      new_basis: newBasis,
      used_gbp: usedGbp,
      used_basis: usedBasis,
    };
  } catch {
    return null;
  }
}

export default async function handler(req: Req, res: Res) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawSet = Array.isArray(req.query?.set) ? req.query?.set[0] : req.query?.set;
  const cleaned = (rawSet || '').trim().toUpperCase().replace(/^#/, '');
  const base = cleaned.replace(/-\d+$/, '');
  const catalog = cleaned.includes('-') ? cleaned : `${base}-1`;

  if (!base || !/^[A-Z0-9-]+$/.test(catalog)) {
    return res.status(400).json({ error: 'Invalid LEGO set number.' });
  }

  const [bv, bo, fx] = await Promise.all([
    fetchBrickVaultMcp(base),
    fetchBrickOwlPrices(catalog),
    getGbpToUsdRate(),
  ]);

  const toUsd = (gbp: number | null) =>
    gbp != null ? Math.round(gbp * fx.rate * 100) / 100 : null;

  const boNewUsd = toUsd(bo?.new_gbp ?? null);
  const boUsedUsd = toUsd(bo?.used_gbp ?? null);

  // Merge strategy:
  // - New/Sealed: prefer BrickVault (direct US USD), fallback to Brick Owl GBP->USD
  // - Used/Built: use Brick Owl sold average GBP->USD
  const marketPriceNew = bv?.current_value_usd ?? boNewUsd;
  const newSource =
    bv?.current_value_usd != null
      ? 'BrickVault'
      : boNewUsd != null
      ? `BrickOwl (${bo?.new_basis})`
      : null;

  const marketPriceUsed = boUsedUsd;
  const usedSource = boUsedUsd != null ? `BrickOwl (${bo?.used_basis})` : null;

  if (marketPriceNew == null && marketPriceUsed == null) {
    return res.status(404).json({
      error: `No market price data found for set #${base}.`,
      brickowl_configured: Boolean(process.env.BRICKOWL_API_KEY?.trim()),
    });
  }

  const sourceParts: string[] = [];
  if (bv?.current_value_usd != null) sourceParts.push('BrickVault');
  if (boUsedUsd != null || (bv?.current_value_usd == null && boNewUsd != null)) {
    sourceParts.push('BrickOwl');
  }

  // Cache for 12 hours at Vercel Edge to stay polite & save quota
  res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');
  return res.status(200).json({
    set_number: base,
    market_price_new: marketPriceNew,
    market_price_used: marketPriceUsed,
    retail_price_usd: bv?.retail_price_usd ?? null,
    retired: bv?.retired ?? null,
    fx_gbp_usd: fx.rate,
    sources: {
      new: newSource,
      used: usedSource,
    },
    price_source: sourceParts.join(' + '),
    brickowl_configured: Boolean(process.env.BRICKOWL_API_KEY?.trim()),
  });
}
