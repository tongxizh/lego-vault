export type LegoCondition =
  | 'Sealed (MISB)'
  | 'Built'
  | 'In Progress'
  | 'Disassembled'
  | 'Wishlist'
  | 'Sold'
  | 'Gifted / Lost';

export type LegoCategory =
  | 'Purchase'
  | 'GWP'
  | 'Insiders Reward'
  | 'Gift'
  | 'Promo / Polybag';

export interface LegoSet {
  id: string;
  set_number: string;
  name: string;
  theme: string;
  category: LegoCategory;
  release_year: number | null;
  pieces: number | null;
  image_url: string;
  purchase_date: string | null; // YYYY-MM-DD or null ("Not sure")
  purchase_price: number; // USD per unit
  retail_price: number | null; // MSRP USD per unit
  market_price: number | null; // General / fallback market price USD per unit
  market_price_new: number | null; // Sealed / MISB market price USD per unit (e.g., BrickVault / BrickOwl New)
  market_price_used: number | null; // Used / Built market price USD per unit (e.g., BrickOwl Used)
  market_price_updated_at: string | null; // ISO date string
  price_source: string; // e.g. 'BrickVault + BrickOwl', 'Manual', ''
  is_watched: boolean; // Starred for periodic Market Watch price refreshes
  sold_price: number | null; // Actual sold price USD per unit (when condition === 'Sold')
  sold_date: string | null; // YYYY-MM-DD
  store: string;
  quantity: number;
  condition: LegoCondition;
  location: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export type LegoSetInput = Omit<LegoSet, 'id' | 'created_at' | 'updated_at'> & {
  id?: string;
};

export interface RebrickableLookupResult {
  set_number: string;
  name: string;
  release_year: number | null;
  pieces: number | null;
  theme: string;
  image_url: string;
  retail_price_usd?: number | null;
}

export type SortField =
  | 'purchase_date_desc'
  | 'purchase_date_asc'
  | 'purchase_price_desc'
  | 'market_price_desc'
  | 'roi_desc'
  | 'pieces_desc'
  | 'set_number_asc';

export const US_STORE_PRESETS = [
  'LEGO.com',
  'LEGO Store',
  'Amazon',
  'Costco',
  'Target',
  'Walmart',
  'China Online Stores',
  'Barnes & Noble',
  'BrickLink',
  'eBay',
  'Facebook Marketplace',
  'Gift',
  'Other',
] as const;

export const THEME_PRESETS = [
  'Star Wars',
  'Icons',
  'Technic',
  'Ideas',
  'Architecture',
  'Botanicals',
  'Speed Champions',
  'Harry Potter',
  'Marvel',
  'Lord of the Rings',
  'Creator 3-in-1',
  'City',
  'Art',
  'Nintendo / Gaming',
  'Modular Buildings',
  'Other',
] as const;

export const CONDITIONS: LegoCondition[] = [
  'Sealed (MISB)',
  'Built',
  'In Progress',
  'Disassembled',
  'Wishlist',
  'Sold',
  'Gifted / Lost',
];

export const CATEGORIES: LegoCategory[] = [
  'Purchase',
  'GWP',
  'Insiders Reward',
  'Gift',
  'Promo / Polybag',
];

export function isFreeCategory(category: LegoCategory | undefined): boolean {
  return (
    category === 'GWP' ||
    category === 'Insiders Reward' ||
    category === 'Gift' ||
    category === 'Promo / Polybag'
  );
}

export function isActiveOwnedCondition(condition: LegoCondition): boolean {
  return condition !== 'Wishlist' && condition !== 'Sold' && condition !== 'Gifted / Lost';
}

export function isFragmentedChinaStore(store: string): boolean {
  const trimmed = store.trim();
  if (!trimmed || trimmed === 'China Online Stores') return false;
  return /china|国内|淘宝|京东|拼多多|天猫|闲鱼|小红书/i.test(trimmed);
}

/**
 * Returns the condition-appropriate market price:
 * - Sealed (MISB) / Wishlist -> prefers market_price_new, falls back to market_price / market_price_used
 * - Built / In Progress / Disassembled -> prefers market_price_used, falls back to market_price / market_price_new
 */
export function getEffectiveMarketPrice(
  set: Pick<LegoSet, 'condition' | 'market_price' | 'market_price_new' | 'market_price_used'>
): { price: number | null; basis: 'New' | 'Used' | 'Est.' } {
  const prefersNew = set.condition === 'Sealed (MISB)' || set.condition === 'Wishlist';
  if (prefersNew) {
    if (set.market_price_new != null) return { price: set.market_price_new, basis: 'New' };
    if (set.market_price != null) return { price: set.market_price, basis: 'Est.' };
    if (set.market_price_used != null) return { price: set.market_price_used, basis: 'Used' };
    return { price: null, basis: 'New' };
  }
  if (set.market_price_used != null) return { price: set.market_price_used, basis: 'Used' };
  if (set.market_price != null) return { price: set.market_price, basis: 'Est.' };
  if (set.market_price_new != null) return { price: set.market_price_new, basis: 'New' };
  return { price: null, basis: 'Used' };
}
