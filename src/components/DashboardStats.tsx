import { Box, DollarSign, Layers, TrendingDown, TrendingUp } from 'lucide-react';
import {
  getEffectiveMarketPrice,
  isActiveOwnedCondition,
  isFreeCategory,
  type LegoSet,
} from '../types';
import { formatInt, formatUSD } from '../lib/format';
import { t, type Lang } from '../lib/i18n';

interface DashboardStatsProps {
  sets: LegoSet[];
  lang: Lang;
}

export function DashboardStats({ sets, lang }: DashboardStatsProps) {
  const owned = sets.filter((s) => isActiveOwnedCondition(s.condition));
  const wishlistCount = sets.filter((s) => s.condition === 'Wishlist').length;
  const soldSets = sets.filter((s) => s.condition === 'Sold');
  const soldBoxes = soldSets.reduce((acc, s) => acc + s.quantity, 0);
  const soldCost = soldSets.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);
  const soldProceeds = soldSets.reduce(
    (acc, s) => acc + (s.sold_price ?? s.purchase_price) * s.quantity,
    0
  );
  const realizedPnl = soldProceeds - soldCost;

  const totalBoxes = owned.reduce((acc, s) => acc + s.quantity, 0);
  const paidOwned = owned.filter((s) => !isFreeCategory(s.category) && s.purchase_price > 0);
  const paidBoxes = paidOwned.reduce((acc, s) => acc + s.quantity, 0);
  const freeOwned = owned.filter((s) => isFreeCategory(s.category) || s.purchase_price === 0);
  const freeBoxes = freeOwned.reduce((acc, s) => acc + s.quantity, 0);
  const totalPieces = owned.reduce((acc, s) => acc + (s.pieces ?? 0) * s.quantity, 0);
  const totalSpent = owned.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);

  // Rigorous valuation: compute Est. Market Value & P&L strictly across priced sets only
  const pricedOwned = owned.filter((s) => getEffectiveMarketPrice(s).price != null);
  const pricedCost = pricedOwned.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);
  const pricedMarketValue = pricedOwned.reduce(
    (acc, s) => acc + (getEffectiveMarketPrice(s).price ?? 0) * s.quantity,
    0
  );
  const pnl = pricedMarketValue - pricedCost;
  const pnlPct = pricedCost > 0 ? (pnl / pricedCost) * 100 : 0;
  const avgCentsPerPiece = totalPieces > 0 ? (totalSpent / totalPieces) * 100 : null;
  const trackedMarketCount = pricedOwned.length;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
          <span>{t('ownedSets', lang)}</span>
          <Box className="w-4 h-4 text-[#D01012] shrink-0" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {formatInt(totalBoxes)}
          </span>
          <span className="text-xs text-slate-500">
            {owned.length === totalBoxes
              ? t('setsUnit', lang)
              : `${t('boxesUnit', lang)} (${owned.length} ${t('uniqueUnit', lang)})`}
          </span>
        </div>
        <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
          {freeBoxes > 0
            ? `${t('includesFree', lang)} ${freeBoxes} ${t('gwpFreeLabel', lang)}`
            : soldBoxes > 0
            ? `${soldBoxes} sold (${realizedPnl >= 0 ? '+' : ''}${formatUSD(realizedPnl)})`
            : wishlistCount > 0
            ? `+ ${wishlistCount} wishlist`
            : t('activeInventory', lang)}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
          <span>{t('totalSpent', lang)}</span>
          <DollarSign className="w-4 h-4 text-amber-500 shrink-0" />
        </div>
        <div className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {formatUSD(totalSpent)}
        </div>
        <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
          {paidBoxes > 0 ? formatUSD(totalSpent / paidBoxes) : '$0.00'} {t('avgPaidBox', lang)}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
          <span>{t('estMarketValue', lang)}</span>
          {pnl >= 0 ? (
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <TrendingDown className="w-4 h-4 text-rose-600 shrink-0" />
          )}
        </div>
        <div className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {trackedMarketCount > 0 ? formatUSD(pricedMarketValue) : '—'}
        </div>
        {trackedMarketCount > 0 ? (
          <div className="mt-1 space-y-0.5">
            <p
              className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                pnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {pnl >= 0 ? '+' : ''}
              {formatUSD(pnl)}
              {pricedCost > 0 ? ` (${pnl >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)` : ''}
            </p>
            <p className="text-[11px] text-slate-400 leading-tight">
              {trackedMarketCount}/{owned.length} {t('setsPriced', lang)} ·{' '}
              {t('pricedCostBasis', lang)} {formatUSD(pricedCost)}
            </p>
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-400">{t('noPricedYet', lang)}</p>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
          <span>{t('totalBricks', lang)}</span>
          <Layers className="w-4 h-4 text-sky-600 shrink-0" />
        </div>
        <div className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {formatInt(totalPieces)}
        </div>
        <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
          {avgCentsPerPiece != null
            ? `${avgCentsPerPiece.toFixed(1)}${t('centsPerPieceAvg', lang)}`
            : t('addPieceHint', lang)}
        </p>
      </div>
    </div>
  );
}
