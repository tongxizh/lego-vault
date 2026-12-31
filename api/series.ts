/**
 * Vercel Serverless Function: GET /api/series?id=modular
 *
 * Dynamically fetches complete collector sub-series catalogs from Rebrickable API
 * using an anchor set's live theme_id so finite series like Modular Buildings and
 * Botanicals auto-update every year when LEGO releases new sets (no hardcoding!).
 *
 * Cached at Vercel Edge for 7 days ($0 cost, near-zero quota usage).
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

interface RebrickableSetRow {
  set_num: string;
  name: string;
  year: number;
  theme_id: number;
  num_parts: number;
  set_img_url: string | null;
}

interface SeriesCatalogItem {
  set_number: string;
  name: string;
  release_year: number | null;
  pieces: number | null;
  theme: string;
  image_url: string;
}

interface AutoThemeConfig {
  mode: 'auto_theme';
  anchorSet: string;
  themeLabel: string;
  minParts: number;
  excludeBase?: string[];
  /** Ensures historic edge-case sets (e.g., 10190 Factory Market Street) are never missed */
  mustIncludeBase?: string[];
}

interface CuratedConfig {
  mode: 'curated';
  themeLabel: string;
  sets: string[];
}

type SeriesConfig = AutoThemeConfig | CuratedConfig;

const SERIES_CONFIGS: Record<string, SeriesConfig> = {
  modular: {
    mode: 'auto_theme',
    anchorSet: '10326-1', // Natural History Museum -> resolves live Modular Buildings theme_id
    themeLabel: 'Modular Buildings',
    minParts: 1200,
    excludeBase: ['10230'], // Exclude Mini Modulars promotional set
    mustIncludeBase: ['10182', '10190'], // Cafe Corner & Market Street (sometimes grouped under Factory)
  },
  botanicals: {
    mode: 'auto_theme',
    anchorSet: '10369-1', // Plum Blossom -> resolves live Botanicals theme_id
    themeLabel: 'Botanicals',
    minParts: 200,
    mustIncludeBase: ['10280', '10281', '10289', '10309', '10311'],
  },
  'technic-supercars': {
    mode: 'curated',
    themeLabel: 'Technic',
    sets: ['42056', '42083', '42115', '42143', '42172', '42232'],
  },
  'houses-of-the-world': {
    mode: 'curated',
    themeLabel: 'Promotional',
    sets: ['40583', '40590', '40594', '40599'],
  },
};

function toBase(setNum: string): string {
  return setNum.trim().toUpperCase().replace(/-\d+$/, '');
}

async function fetchSingleSet(
  baseNum: string,
  headers: Record<string, string>,
  themeLabel: string
): Promise<SeriesCatalogItem | null> {
  try {
    const res = await fetch(
      `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(`${baseNum}-1`)}/`,
      { headers }
    );
    if (!res.ok) return null;
    const row = (await res.json()) as RebrickableSetRow;
    return {
      set_number: toBase(row.set_num || baseNum),
      name: row.name || `LEGO #${baseNum}`,
      release_year: row.year || null,
      pieces: row.num_parts || null,
      theme: themeLabel,
      image_url: row.set_img_url || '',
    };
  } catch {
    return null;
  }
}

export default async function handler(req: Req, res: Res) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const seriesId = (rawId || '').trim().toLowerCase();
  const config = SERIES_CONFIGS[seriesId];

  if (!config) {
    return res.status(400).json({ error: `Unknown series id: "${seriesId}".` });
  }

  const apiKey = process.env.REBRICKABLE_API_KEY?.trim();
  if (!apiKey) {
    return res.status(501).json({ error: 'NOT_CONFIGURED' });
  }

  const headers = {
    Authorization: `key ${apiKey}`,
    Accept: 'application/json',
  };

  try {
    let items: SeriesCatalogItem[] = [];

    if (config.mode === 'curated') {
      const results = await Promise.all(
        config.sets.map((num) => fetchSingleSet(num, headers, config.themeLabel))
      );
      items = results.filter((x): x is SeriesCatalogItem => x !== null);
    } else {
      // 1. Resolve live theme_id from anchor set (self-healing if Rebrickable reorganizes theme IDs)
      const anchorRes = await fetch(
        `https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(config.anchorSet)}/`,
        { headers }
      );
      if (!anchorRes.ok) {
        return res.status(502).json({ error: `Rebrickable anchor lookup failed (HTTP ${anchorRes.status}).` });
      }
      const anchorData = (await anchorRes.json()) as RebrickableSetRow;
      if (!anchorData.theme_id) {
        return res.status(502).json({ error: 'Could not resolve theme_id from anchor set.' });
      }

      // 2. Fetch all mainline sets in that theme (auto-discovers future yearly releases!)
      const listRes = await fetch(
        `https://rebrickable.com/api/v3/lego/sets/?theme_id=${anchorData.theme_id}&min_parts=${config.minParts}&page_size=100&ordering=year`,
        { headers }
      );
      if (!listRes.ok) {
        return res.status(502).json({ error: `Rebrickable theme list failed (HTTP ${listRes.status}).` });
      }
      const listData = (await listRes.json()) as { results?: RebrickableSetRow[] };
      const excluded = new Set((config.excludeBase || []).map(toBase));
      const seen = new Set<string>();

      for (const row of listData.results || []) {
        // Keep standard retail releases (e.g., 10326-1, 11371-1), skip bundles/packs
        if (!/^\d{4,6}-1$/.test(row.set_num)) continue;
        const base = toBase(row.set_num);
        if (excluded.has(base) || seen.has(base)) continue;
        seen.add(base);
        items.push({
          set_number: base,
          name: row.name,
          release_year: row.year || null,
          pieces: row.num_parts || null,
          theme: config.themeLabel,
          image_url: row.set_img_url || '',
        });
      }

      // 3. Ensure any historic edge-case sets (e.g., 10190 Market Street) are present
      const missingMust = (config.mustIncludeBase || []).filter((b) => !seen.has(toBase(b)));
      if (missingMust.length > 0) {
        const extra = await Promise.all(
          missingMust.map((b) => fetchSingleSet(b, headers, config.themeLabel))
        );
        for (const item of extra) {
          if (item && !seen.has(item.set_number)) {
            seen.add(item.set_number);
            items.push(item);
          }
        }
      }
    }

    // Sort chronologically (oldest -> newest, then set_number ascending)
    items.sort((a, b) => {
      const yrDiff = (a.release_year ?? 9999) - (b.release_year ?? 9999);
      if (yrDiff !== 0) return yrDiff;
      return a.set_number.localeCompare(b.set_number, undefined, { numeric: true });
    });

    // Cache at Vercel Edge for 7 days
    res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=86400');
    return res.status(200).json({
      id: seriesId,
      source: 'rebrickable_live',
      auto_updates: config.mode === 'auto_theme',
      updated_at: new Date().toISOString(),
      sets: items,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load series catalog.',
    });
  }
}
