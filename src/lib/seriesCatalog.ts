import { getRebrickableApiKey } from './rebrickable';

export type SeriesId = 'modular' | 'botanicals' | 'technic-supercars' | 'houses-of-the-world';

export interface SeriesCatalogItem {
  set_number: string;
  name: string;
  release_year: number | null;
  pieces: number | null;
  theme: string;
  image_url: string;
}

export interface SeriesDefinition {
  id: SeriesId;
  titleEn: string;
  titleZh: string;
  subtitleEn: string;
  subtitleZh: string;
  autoUpdates: boolean;
  themeName: string;
  fallbackSets: SeriesCatalogItem[];
}

export interface SeriesCatalogResponse {
  id: SeriesId;
  source: 'rebrickable_live' | 'fallback';
  auto_updates: boolean;
  updated_at: string;
  sets: SeriesCatalogItem[];
}

export const COLLECTOR_SERIES: SeriesDefinition[] = [
  {
    id: 'modular',
    titleEn: 'Modular Buildings',
    titleZh: '街景建筑系列',
    subtitleEn: 'Complete 2007–Present mainline street (auto-updates yearly via Rebrickable)',
    subtitleZh: '2007 至今全部官方主线街景（每年出新款通过 Rebrickable 自动更新）',
    autoUpdates: true,
    themeName: 'Modular Buildings',
    fallbackSets: [
      { set_number: '10182', name: 'Café Corner', release_year: 2007, pieces: 2056, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10190', name: 'Market Street', release_year: 2007, pieces: 1248, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10185', name: 'Green Grocer', release_year: 2008, pieces: 2352, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10197', name: 'Fire Brigade', release_year: 2009, pieces: 2231, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10211', name: 'Grand Emporium', release_year: 2010, pieces: 2182, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10218', name: 'Pet Shop', release_year: 2011, pieces: 2032, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10224', name: 'Town Hall', release_year: 2012, pieces: 2766, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10232', name: 'Palace Cinema', release_year: 2013, pieces: 2196, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10243', name: 'Parisian Restaurant', release_year: 2014, pieces: 2469, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10246', name: "Detective's Office", release_year: 2015, pieces: 2262, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10251', name: 'Brick Bank', release_year: 2016, pieces: 2380, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10255', name: 'Assembly Square', release_year: 2017, pieces: 4002, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10260', name: 'Downtown Diner', release_year: 2018, pieces: 2480, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10264', name: 'Corner Garage', release_year: 2019, pieces: 2569, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10270', name: 'Bookshop', release_year: 2020, pieces: 2504, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10278', name: 'Police Station', release_year: 2021, pieces: 2923, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10297', name: 'Boutique Hotel', release_year: 2022, pieces: 3066, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10312', name: 'Jazz Club', release_year: 2023, pieces: 2899, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10326', name: 'Natural History Museum', release_year: 2023, pieces: 4014, theme: 'Modular Buildings', image_url: '' },
      { set_number: '10350', name: 'Tudor Corner', release_year: 2025, pieces: 3266, theme: 'Modular Buildings', image_url: '' },
      { set_number: '11371', name: 'Shopping Street', release_year: 2026, pieces: 3457, theme: 'Modular Buildings', image_url: '' },
    ],
  },
  {
    id: 'botanicals',
    titleEn: 'Botanicals',
    titleZh: '植物花艺系列',
    subtitleEn: 'Official LEGO Botanical Collection (auto-updates via Rebrickable)',
    subtitleZh: '官方植物花艺收藏线（通过 Rebrickable 自动同步新款）',
    autoUpdates: true,
    themeName: 'Botanicals',
    fallbackSets: [
      { set_number: '10280', name: 'Flower Bouquet', release_year: 2021, pieces: 756, theme: 'Botanicals', image_url: '' },
      { set_number: '10281', name: 'Bonsai Tree', release_year: 2021, pieces: 878, theme: 'Botanicals', image_url: '' },
      { set_number: '10289', name: 'Bird of Paradise', release_year: 2021, pieces: 1173, theme: 'Botanicals', image_url: '' },
      { set_number: '10309', name: 'Succulents', release_year: 2022, pieces: 771, theme: 'Botanicals', image_url: '' },
      { set_number: '10311', name: 'Orchid', release_year: 2022, pieces: 608, theme: 'Botanicals', image_url: '' },
      { set_number: '10313', name: 'Wildflower Bouquet', release_year: 2023, pieces: 939, theme: 'Botanicals', image_url: '' },
      { set_number: '10314', name: 'Dried Flower Centerpiece', release_year: 2023, pieces: 812, theme: 'Botanicals', image_url: '' },
      { set_number: '10328', name: 'Bouquet of Roses', release_year: 2024, pieces: 822, theme: 'Botanicals', image_url: '' },
      { set_number: '10329', name: 'Tiny Plants', release_year: 2023, pieces: 758, theme: 'Botanicals', image_url: '' },
      { set_number: '10368', name: 'Chrysanthemum', release_year: 2024, pieces: 278, theme: 'Botanicals', image_url: '' },
      { set_number: '10369', name: 'Plum Blossom', release_year: 2024, pieces: 327, theme: 'Botanicals', image_url: '' },
      { set_number: '10343', name: 'Mini Orchid', release_year: 2025, pieces: 274, theme: 'Botanicals', image_url: '' },
      { set_number: '10344', name: 'Lucky Bamboo', release_year: 2025, pieces: 325, theme: 'Botanicals', image_url: '' },
    ],
  },
  {
    id: 'technic-supercars',
    titleEn: 'Technic 1:8 Supercars',
    titleZh: '机械组 1:8 旗舰超跑',
    subtitleEn: 'Finite 1:8 Ultimate Car Concept flagship line (no Technic bloat)',
    subtitleZh: '精选 1:8 旗舰超跑收藏线（不混入几百款普通机械组）',
    autoUpdates: false,
    themeName: 'Technic',
    fallbackSets: [
      { set_number: '42056', name: 'Porsche 911 GT3 RS', release_year: 2016, pieces: 2704, theme: 'Technic', image_url: '' },
      { set_number: '42083', name: 'Bugatti Chiron', release_year: 2018, pieces: 3599, theme: 'Technic', image_url: '' },
      { set_number: '42115', name: 'Lamborghini Sián FKP 37', release_year: 2020, pieces: 3696, theme: 'Technic', image_url: '' },
      { set_number: '42143', name: 'Ferrari Daytona SP3', release_year: 2022, pieces: 3778, theme: 'Technic', image_url: '' },
      { set_number: '42172', name: 'McLaren P1', release_year: 2024, pieces: 3893, theme: 'Technic', image_url: '' },
      { set_number: '42232', name: "Koenigsegg Sadair's Spear Megacar", release_year: 2026, pieces: 4104, theme: 'Technic', image_url: '' },
    ],
  },
  {
    id: 'houses-of-the-world',
    titleEn: 'Houses of the World',
    titleZh: '世界建筑满赠 (4盒)',
    subtitleEn: 'Complete 4-set LEGO Insiders GWP collection',
    subtitleZh: '官网会员限定 4 盒满赠微缩建筑合集',
    autoUpdates: false,
    themeName: 'Promotional',
    fallbackSets: [
      { set_number: '40583', name: 'Houses of the World 1', release_year: 2023, pieces: 348, theme: 'Promotional', image_url: '' },
      { set_number: '40590', name: 'Houses of the World 2', release_year: 2023, pieces: 270, theme: 'Promotional', image_url: '' },
      { set_number: '40594', name: 'Houses of the World 3', release_year: 2023, pieces: 278, theme: 'Promotional', image_url: '' },
      { set_number: '40599', name: 'Houses of the World 4', release_year: 2023, pieces: 318, theme: 'Promotional', image_url: '' },
    ],
  },
];

const CACHE_PREFIX = 'brickvault_series_v2_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours in browser localStorage

function readCache(seriesId: SeriesId): SeriesCatalogResponse | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${seriesId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: SeriesCatalogResponse };
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(seriesId: SeriesId, data: SeriesCatalogResponse): void {
  try {
    localStorage.setItem(
      `${CACHE_PREFIX}${seriesId}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore quota issues
  }
}

export async function fetchSeriesCatalog(
  seriesId: SeriesId,
  forceRefresh = false
): Promise<SeriesCatalogResponse> {
  const def = COLLECTOR_SERIES.find((s) => s.id === seriesId);
  if (!def) {
    throw new Error(`Unknown series: ${seriesId}`);
  }

  if (!forceRefresh) {
    const cached = readCache(seriesId);
    if (cached && cached.sets.length > 0) return cached;
  }

  // 1. Try secure Vercel Serverless endpoint (/api/series) with 10s safety timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const url = `/api/series?id=${encodeURIComponent(seriesId)}${forceRefresh ? `&t=${Date.now()}` : ''}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as SeriesCatalogResponse;
      if (Array.isArray(data.sets) && data.sets.length > 0) {
        writeCache(seriesId, data);
        return data;
      }
    }
  } catch {
    // Fall through to client-side or offline fallback
  }

  // 2. Optional client-side Rebrickable fallback when running locally without Vercel serverless
  const clientKey = getRebrickableApiKey();
  if (clientKey && def.autoUpdates) {
    try {
      const anchor = seriesId === 'modular' ? '10326-1' : '10369-1';
      const minParts = seriesId === 'modular' ? 1200 : 200;
      const keyParam = `key=${encodeURIComponent(clientKey)}`;
      const aRes = await fetch(`https://rebrickable.com/api/v3/lego/sets/${anchor}/?${keyParam}`);
      if (aRes.ok) {
        const aData = (await aRes.json()) as { theme_id?: number };
        if (aData.theme_id) {
          const lRes = await fetch(
            `https://rebrickable.com/api/v3/lego/sets/?theme_id=${aData.theme_id}&min_parts=${minParts}&page_size=100&ordering=year&${keyParam}`
          );
          if (lRes.ok) {
            const lData = (await lRes.json()) as {
              results?: Array<{
                set_num: string;
                name: string;
                year: number;
                num_parts: number;
                set_img_url: string | null;
              }>;
            };
            const liveMap = new Map<string, SeriesCatalogItem>();
            for (const row of lData.results || []) {
              if (!/^\d{4,6}-1$/.test(row.set_num)) continue;
              const base = row.set_num.replace(/-\d+$/, '');
              if (seriesId === 'modular' && base === '10230') continue;
              liveMap.set(base, {
                set_number: base,
                name: row.name,
                release_year: row.year || null,
                pieces: row.num_parts || null,
                theme: def.themeName,
                image_url: row.set_img_url || '',
              });
            }
            for (const fb of def.fallbackSets) {
              if (!liveMap.has(fb.set_number)) {
                liveMap.set(fb.set_number, fb);
              }
            }
            const merged = Array.from(liveMap.values()).sort((a, b) => {
              const yd = (a.release_year ?? 9999) - (b.release_year ?? 9999);
              return yd !== 0
                ? yd
                : a.set_number.localeCompare(b.set_number, undefined, { numeric: true });
            });
            const resp: SeriesCatalogResponse = {
              id: seriesId,
              source: 'rebrickable_live',
              auto_updates: true,
              updated_at: new Date().toISOString(),
              sets: merged,
            };
            writeCache(seriesId, resp);
            return resp;
          }
        }
      }
    } catch {
      // Fall through to built-in fallback
    }
  }

  // 3. Built-in fallback (always works offline / without keys)
  return {
    id: seriesId,
    source: 'fallback',
    auto_updates: def.autoUpdates,
    updated_at: new Date().toISOString(),
    sets: def.fallbackSets,
  };
}
