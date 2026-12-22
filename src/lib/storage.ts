import { getEffectiveMarketPrice, type LegoSet, type LegoSetInput } from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

const STORAGE_KEY = 'brickvault_lego_sets_v1';
const DEMO_FLAG_KEY = 'brickvault_is_demo_v1';
let supabaseHasCategoryColumn: boolean | null = null;
let supabaseHasDualPriceColumns: boolean | null = null;
let supabaseHasWatchColumns: boolean | null = null;

export const DEMO_SETS: LegoSet[] = [
  {
    id: 'demo-10316',
    set_number: '10316',
    name: 'The Lord of the Rings: Rivendell',
    theme: 'Lord of the Rings',
    category: 'Purchase',
    release_year: 2023,
    pieces: 6167,
    image_url: 'https://cdn.rebrickable.com/media/sets/10316-1.jpg',
    purchase_date: '2025-11-28',
    purchase_price: 449.99,
    retail_price: 499.99,
    market_price: 515.0,
    market_price_new: 530.0,
    market_price_used: 440.0,
    market_price_updated_at: '2026-12-01',
    price_source: 'Manual',
    is_watched: true,
    sold_price: null,
    sold_date: null,
    store: 'LEGO.com',
    quantity: 1,
    condition: 'Built',
    location: 'Living Room Display Shelf',
    notes: 'Black Friday VIP 2x points + GWP bonus.',
    created_at: '2025-11-28T18:00:00.000Z',
    updated_at: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 'demo-75192',
    set_number: '75192',
    name: 'Millennium Falcon (UCS)',
    theme: 'Star Wars',
    category: 'Purchase',
    release_year: 2017,
    pieces: 7541,
    image_url: 'https://cdn.rebrickable.com/media/sets/75192-1.jpg',
    purchase_date: '2026-05-04',
    purchase_price: 739.99,
    retail_price: 849.99,
    market_price: 860.0,
    market_price_new: 860.0,
    market_price_used: 690.0,
    market_price_updated_at: '2026-12-01',
    price_source: 'Manual',
    is_watched: true,
    sold_price: null,
    sold_date: null,
    store: 'Costco',
    quantity: 1,
    condition: 'Sealed (MISB)',
    location: 'Closet Top Shelf',
    notes: 'May the 4th deal — keeping sealed until display coffee table is ready.',
    created_at: '2026-05-04T15:30:00.000Z',
    updated_at: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 'demo-10311',
    set_number: '10311',
    name: 'Orchid',
    theme: 'Botanicals',
    category: 'Purchase',
    release_year: 2022,
    pieces: 608,
    image_url: 'https://cdn.rebrickable.com/media/sets/10311-1.jpg',
    purchase_date: '2026-02-14',
    purchase_price: 39.99,
    retail_price: 49.99,
    market_price: 48.0,
    market_price_new: 52.0,
    market_price_used: 38.0,
    market_price_updated_at: '2026-11-15',
    price_source: 'Manual',
    is_watched: false,
    sold_price: null,
    sold_date: null,
    store: 'Target',
    quantity: 1,
    condition: 'Built',
    location: 'Home Office Desk',
    notes: '20% off sale at Target.',
    created_at: '2026-02-14T19:00:00.000Z',
    updated_at: '2026-11-15T10:00:00.000Z',
  },
  {
    id: 'demo-42143',
    set_number: '42143',
    name: 'Ferrari Daytona SP3',
    theme: 'Technic',
    category: 'Purchase',
    release_year: 2022,
    pieces: 3778,
    image_url: 'https://cdn.rebrickable.com/media/sets/42143-1.jpg',
    purchase_date: '2026-08-19',
    purchase_price: 379.0,
    retail_price: 449.99,
    market_price: 465.0,
    market_price_new: 465.0,
    market_price_used: 350.0,
    market_price_updated_at: '2026-12-01',
    price_source: 'Manual',
    is_watched: true,
    sold_price: null,
    sold_date: null,
    store: 'Amazon',
    quantity: 1,
    condition: 'In Progress',
    location: 'Study Table',
    notes: 'Currently on Box 2 (gearbox assembly).',
    created_at: '2026-08-19T21:00:00.000Z',
    updated_at: '2026-12-01T12:00:00.000Z',
  },
];

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `lego-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function isUsingDemoData(): boolean {
  return localStorage.getItem(DEMO_FLAG_KEY) === 'true';
}

export function clearDemoFlag(): void {
  localStorage.removeItem(DEMO_FLAG_KEY);
}

function readLocalSets(): LegoSet[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    // Seed sample collection on very first launch so charts & cards are immediately testable
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEMO_SETS));
    localStorage.setItem(DEMO_FLAG_KEY, 'true');
    return DEMO_SETS;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<LegoSet>[]).map((s) => ({
      ...(s as LegoSet),
      category: s.category || 'Purchase',
      market_price_new: s.market_price_new ?? null,
      market_price_used: s.market_price_used ?? null,
      price_source: s.price_source ?? '',
      is_watched: Boolean(s.is_watched),
      sold_price: s.sold_price ?? null,
      sold_date: s.sold_date ?? null,
    }));
  } catch {
    return [];
  }
}

function writeLocalSets(sets: LegoSet[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
}

async function getActiveSupabaseUserId(): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function loadSets(): Promise<{ sets: LegoSet[]; mode: 'supabase' | 'local' }> {
  const userId = await getActiveSupabaseUserId();
  if (userId && supabase) {
    const { data, error } = await supabase
      .from('lego_sets')
      .select('*')
      .order('purchase_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load from Supabase: ${error.message}`);
    }
    const rows = (data ?? []) as Partial<LegoSet>[];
    if (rows.length > 0) {
      supabaseHasCategoryColumn = 'category' in rows[0];
      supabaseHasDualPriceColumns = 'market_price_new' in rows[0];
      supabaseHasWatchColumns = 'is_watched' in rows[0];
    }
    const normalized: LegoSet[] = rows.map((s) => ({
      ...(s as LegoSet),
      category: s.category || 'Purchase',
      market_price_new: s.market_price_new ?? null,
      market_price_used: s.market_price_used ?? null,
      price_source: s.price_source ?? '',
      is_watched: Boolean(s.is_watched),
      sold_price: s.sold_price ?? null,
      sold_date: s.sold_date ?? null,
    }));
    return { sets: normalized, mode: 'supabase' };
  }

  return { sets: readLocalSets(), mode: 'local' };
}

function buildSupabaseRow(input: LegoSetInput, userId: string, now: string): Record<string, unknown> {
  const {
    sold_price,
    sold_date,
    category,
    market_price_new,
    market_price_used,
    is_watched,
    price_source,
    ...baseFields
  } = input;
  const payload: Record<string, unknown> = {
    ...baseFields,
    user_id: userId,
    updated_at: now,
  };
  if (input.condition === 'Sold' || sold_price != null || sold_date != null) {
    payload.sold_price = sold_price;
    payload.sold_date = sold_date;
  }
  if (supabaseHasCategoryColumn !== false || (category && category !== 'Purchase')) {
    payload.category = category || 'Purchase';
  }
  if (
    supabaseHasDualPriceColumns !== false ||
    market_price_new != null ||
    market_price_used != null
  ) {
    payload.market_price_new = market_price_new;
    payload.market_price_used = market_price_used;
  }
  if (supabaseHasWatchColumns !== false || is_watched || price_source) {
    payload.is_watched = Boolean(is_watched);
    payload.price_source = price_source || '';
  }
  return payload;
}

export async function saveSet(input: LegoSetInput): Promise<LegoSet> {
  const now = new Date().toISOString();
  const userId = await getActiveSupabaseUserId();

  if (userId && supabase) {
    const payload = buildSupabaseRow(input, userId, now);

    if (input.id) {
      const { data, error } = await supabase
        .from('lego_sets')
        .update(payload)
        .eq('id', input.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as LegoSet;
    } else {
      const { data, error } = await supabase
        .from('lego_sets')
        .insert({ ...payload, created_at: now })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as LegoSet;
    }
  }

  // LocalStorage mode
  const existing = readLocalSets();
  clearDemoFlag();

  if (input.id) {
    const idx = existing.findIndex((s) => s.id === input.id);
    const updated: LegoSet = {
      ...input,
      id: input.id,
      created_at: idx >= 0 ? existing[idx].created_at : now,
      updated_at: now,
    };
    if (idx >= 0) {
      existing[idx] = updated;
    } else {
      existing.unshift(updated);
    }
    writeLocalSets(existing);
    return updated;
  }

  const created: LegoSet = {
    ...input,
    id: generateId(),
    created_at: now,
    updated_at: now,
  };
  writeLocalSets([created, ...existing]);
  return created;
}

export async function bulkInsertSets(inputs: LegoSetInput[]): Promise<LegoSet[]> {
  if (inputs.length === 0) return [];
  const now = new Date().toISOString();
  const userId = await getActiveSupabaseUserId();

  if (userId && supabase) {
    const rows = inputs.map((item) => {
      const { id: _ignored, ...rest } = item;
      return { ...buildSupabaseRow(rest, userId, now), created_at: now };
    });
    const { data, error } = await supabase.from('lego_sets').insert(rows).select();
    if (error) throw new Error(error.message);
    return (data ?? []) as LegoSet[];
  }

  const existing = readLocalSets();
  clearDemoFlag();
  const created: LegoSet[] = inputs.map((item) => ({
    ...item,
    id: generateId(),
    created_at: now,
    updated_at: now,
  }));
  writeLocalSets([...created, ...existing]);
  return created;
}

export async function removeSet(id: string): Promise<void> {
  const userId = await getActiveSupabaseUserId();
  if (userId && supabase) {
    const { error } = await supabase.from('lego_sets').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return;
  }

  const existing = readLocalSets().filter((s) => s.id !== id);
  writeLocalSets(existing);
}

export async function clearAllLocalSets(): Promise<void> {
  clearDemoFlag();
  writeLocalSets([]);
}

export async function restoreDemoLocalSets(): Promise<LegoSet[]> {
  localStorage.setItem(DEMO_FLAG_KEY, 'true');
  writeLocalSets(DEMO_SETS);
  return DEMO_SETS;
}

export async function importSetsFromJson(rawJson: string): Promise<LegoSet[]> {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('JSON file must contain an array of LEGO sets.');
  }

  const now = new Date().toISOString();
  const sanitized: LegoSet[] = parsed.map((item) => ({
    id: typeof item.id === 'string' && item.id ? item.id : generateId(),
    set_number: String(item.set_number ?? '').trim(),
    name: String(item.name ?? 'Untitled Set').trim(),
    theme: String(item.theme ?? 'Other').trim(),
    category: item.category || 'Purchase',
    release_year: item.release_year ? Number(item.release_year) : null,
    pieces: item.pieces ? Number(item.pieces) : null,
    image_url: String(item.image_url ?? ''),
    purchase_date: item.purchase_date ? String(item.purchase_date) : null,
    purchase_price: Number(item.purchase_price ?? 0),
    retail_price: item.retail_price != null && item.retail_price !== '' ? Number(item.retail_price) : null,
    market_price: item.market_price != null && item.market_price !== '' ? Number(item.market_price) : null,
    market_price_new:
      item.market_price_new != null && item.market_price_new !== ''
        ? Number(item.market_price_new)
        : null,
    market_price_used:
      item.market_price_used != null && item.market_price_used !== ''
        ? Number(item.market_price_used)
        : null,
    market_price_updated_at: item.market_price_updated_at ? String(item.market_price_updated_at) : null,
    price_source: String(item.price_source ?? ''),
    is_watched: Boolean(item.is_watched),
    sold_price: item.sold_price != null && item.sold_price !== '' ? Number(item.sold_price) : null,
    sold_date: item.sold_date ? String(item.sold_date) : null,
    store: String(item.store ?? 'Other'),
    quantity: Math.max(1, Number(item.quantity ?? 1)),
    condition: item.condition || 'Sealed (MISB)',
    location: String(item.location ?? ''),
    notes: String(item.notes ?? ''),
    created_at: String(item.created_at ?? now),
    updated_at: now,
  }));

  const userId = await getActiveSupabaseUserId();
  if (userId && supabase) {
    const rows = sanitized.map(({ id: _ignored, ...rest }) => ({ ...rest, user_id: userId }));
    const { data, error } = await supabase.from('lego_sets').insert(rows).select();
    if (error) throw new Error(error.message);
    return (data ?? []) as LegoSet[];
  }

  clearDemoFlag();
  writeLocalSets(sanitized);
  return sanitized;
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSetsToCsv(sets: LegoSet[]): void {
  const headers = [
    'set_number',
    'name',
    'theme',
    'category',
    'release_year',
    'pieces',
    'purchase_date',
    'purchase_price_usd',
    'retail_price_usd',
    'market_price_usd',
    'market_price_new_usd',
    'market_price_used_usd',
    'market_price_updated_at',
    'price_source',
    'is_watched',
    'sold_price_usd',
    'sold_date',
    'realized_pnl_usd',
    'store',
    'quantity',
    'total_paid_usd',
    'total_market_value_usd',
    'condition',
    'location',
    'notes',
    'image_url',
  ];

  const rows = sets.map((s) => {
    const effMarket = getEffectiveMarketPrice(s).price;
    return [
      s.set_number,
      s.name,
      s.theme,
      s.category || 'Purchase',
      s.release_year,
      s.pieces,
      s.purchase_date,
      s.purchase_price,
      s.retail_price,
      s.market_price,
      s.market_price_new,
      s.market_price_used,
      s.market_price_updated_at,
      s.price_source || '',
      s.is_watched ? 'true' : 'false',
      s.sold_price,
      s.sold_date,
      s.condition === 'Sold' && s.sold_price != null
        ? ((s.sold_price - s.purchase_price) * s.quantity).toFixed(2)
        : '',
      s.store,
      s.quantity,
      (s.purchase_price * s.quantity).toFixed(2),
      effMarket != null ? (effMarket * s.quantity).toFixed(2) : '',
      s.condition,
      s.location,
      s.notes,
      s.image_url,
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `brickvault-lego-collection-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportSetsToJson(sets: LegoSet[]): void {
  const blob = new Blob([JSON.stringify(sets, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `brickvault-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
