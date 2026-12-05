import type { LegoCondition, LegoSet } from '../types';

export function formatUSD(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatInt(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

export function calcRoi(set: LegoSet): { diff: number; pct: number } | null {
  const referencePrice = set.condition === 'Sold' ? set.sold_price : set.market_price;
  if (referencePrice == null || set.purchase_price <= 0) return null;
  const paid = set.purchase_price * set.quantity;
  const value = referencePrice * set.quantity;
  const diff = value - paid;
  const pct = (diff / paid) * 100;
  return { diff, pct };
}

export function calcCentsPerPiece(set: LegoSet): number | null {
  if (!set.pieces || set.pieces <= 0 || set.purchase_price <= 0) return null;
  return (set.purchase_price / set.pieces) * 100;
}

export function getConditionBadgeClass(condition: LegoCondition): string {
  switch (condition) {
    case 'Sealed (MISB)':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Built':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'In Progress':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'Disassembled':
      return 'bg-slate-200 text-slate-700 border-slate-300';
    case 'Wishlist':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'Sold':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'Gifted / Lost':
      return 'bg-stone-200 text-stone-700 border-stone-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
