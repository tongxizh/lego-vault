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
  purchase_date: string; // YYYY-MM-DD
  purchase_price: number; // USD per unit
  retail_price: number | null; // MSRP USD per unit
  market_price: number | null; // Current estimated market price USD per unit
  market_price_updated_at: string | null; // ISO date string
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
