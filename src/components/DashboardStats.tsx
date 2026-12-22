import { Box, DollarSign, Gift, Layers, TrendingDown, TrendingUp } from 'lucide-react';
import {
  getEffectiveMarketPrice,
  isActiveOwnedCondition,
  isFreeCategory,
  type LegoSet,
} from '../types';
import { calcCentsPerPiece, calcRoi, formatInt, formatUSD } from '../lib/format';
import { t, type Lang } from '../lib/i18n';

interface DashboardStatsProps {
  sets: LegoSet[];
  compact?: boolean;
  lang: Lang;
}

export function DashboardStats({ sets, compact = false, lang }: DashboardStatsProps) {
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
  const freeMarketValue = freeOwned.reduce(
    (acc, s) => acc + (getEffectiveMarketPrice(s).price ?? 0) * s.quantity,
    0
  );
  const totalPieces = owned.reduce((acc, s) => acc + (s.pieces ?? 0) * s.quantity, 0);
  const totalSpent = owned.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);

  // Rigorous valuation: compute Est. Market Value & P&L strictly across priced sets only
  // (never dilutes ROI by mixing unpriced sets at cost basis)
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

  const byStore = Object.entries(
    owned.reduce<Record<string, { spent: number; boxes: number }>>((acc, s) => {
      const key = s.store || 'Other';
      if (!acc[key]) acc[key] = { spent: 0, boxes: 0 };
      acc[key].spent += s.purchase_price * s.quantity;
      acc[key].boxes += s.quantity;
      return acc;
    }, {})
  ).sort((a, b) => b[1].spent - a[1].spent);

  const byTheme = Object.entries(
    owned.reduce<Record<string, { spent: number; value: number; boxes: number; pieces: number }>>(
      (acc, s) => {
        const key = s.theme || 'Other';
        if (!acc[key]) acc[key] = { spent: 0, value: 0, boxes: 0, pieces: 0 };
        acc[key].spent += s.purchase_price * s.quantity;
        acc[key].value += (getEffectiveMarketPrice(s).price ?? s.purchase_price) * s.quantity;
        acc[key].boxes += s.quantity;
        acc[key].pieces += (s.pieces ?? 0) * s.quantity;
        return acc;
      },
      {}
    )
  ).sort((a, b) => b[1].spent - a[1].spent);

  const byYear = Object.entries(
    owned.reduce<Record<string, { spent: number; boxes: number }>>((acc, s) => {
      const yr = s.purchase_date ? s.purchase_date.slice(0, 4) : '__UNKNOWN__';
      if (!acc[yr]) acc[yr] = { spent: 0, boxes: 0 };
      acc[yr].spent += s.purchase_price * s.quantity;
      acc[yr].boxes += s.quantity;
      return acc;
    }, {})
  ).sort((a, b) => {
    if (a[0] === '__UNKNOWN__') return 1;
    if (b[0] === '__UNKNOWN__') return -1;
    return b[0].localeCompare(a[0]);
  });

  const topRoi = owned
    .map((s) => ({ set: s, roi: calcRoi(s) }))
    .filter(
      (x): x is { set: LegoSet; roi: { diff: number; pct: number; isFree: boolean } } =>
        x.roi !== null && x.roi.pct !== null
    )
    .sort((a, b) => b.roi.pct - a.roi.pct)
    .slice(0, 5);

  const bestValuePerPiece = owned
    .map((s) => ({ set: s, cpp: calcCentsPerPiece(s) }))
    .filter((x): x is { set: LegoSet; cpp: number } => x.cpp !== null)
    .sort((a, b) => a.cpp - b.cpp)
    .slice(0, 5);

  const maxStoreSpend = byStore[0]?.[1].spent || 1;
  const maxThemeSpend = byTheme[0]?.[1].spent || 1;
  const maxYearSpend = Math.max(...byYear.map(([, v]) => v.spent), 1);

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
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

      {/* Free / GWP Bonus Summary Banner (Analytics view) */}
      {!compact && freeBoxes > 0 && (
        <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-rose-950">
                {t('gwpBonusTitle', lang)} ({freeBoxes})
              </h3>
              <p className="text-xs text-rose-700 mt-0.5">{t('gwpBonusDesc', lang)}</p>
            </div>
          </div>
          <div className="text-lg font-bold text-emerald-700">+{formatUSD(freeMarketValue)}</div>
        </div>
      )}

      {/* Realized P&L Summary Banner for Sold Sets (Analytics view) */}
      {!compact && soldSets.length > 0 && (
        <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-indigo-950">
              {t('soldArchiveTitle', lang)} ({soldBoxes})
            </h3>
            <p className="text-xs text-indigo-700 mt-0.5">
              {t('originalCost', lang)}: {formatUSD(soldCost)} · {t('totalProceeds', lang)}:{' '}
              {formatUSD(soldProceeds)}
            </p>
          </div>
          <div
            className={`text-lg font-bold ${
              realizedPnl >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {realizedPnl >= 0 ? '+' : ''}
            {formatUSD(realizedPnl)}
            {soldCost > 0 && (
              <span className="text-xs font-semibold ml-1.5">
                ({realizedPnl >= 0 ? '+' : ''}
                {((realizedPnl / soldCost) * 100).toFixed(1)}%)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Full Analytics Breakdown */}
      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Spend by Store */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">{t('spendByStore', lang)}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('spendByStoreDesc', lang)}</p>
            <div className="mt-4 space-y-3">
              {byStore.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">{t('noOwnedYet', lang)}</p>
              ) : (
                byStore.map(([store, stats]) => (
                  <div key={store} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {store}{' '}
                        <span className="text-slate-400 font-normal">({stats.boxes})</span>
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatUSD(stats.spent)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D01012] rounded-full transition-all"
                        style={{ width: `${Math.max(4, (stats.spent / maxStoreSpend) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Spend by Theme */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              {t('collectionByTheme', lang)}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('collectionByThemeDesc', lang)}</p>
            <div className="mt-4 space-y-3">
              {byTheme.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">{t('noOwnedYet', lang)}</p>
              ) : (
                byTheme.map(([theme, stats]) => {
                  const diff = stats.value - stats.spent;
                  return (
                    <div key={theme} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-800">
                          {theme}{' '}
                          <span className="text-slate-400 font-normal">
                            ({stats.boxes} · {formatInt(stats.pieces)} pcs)
                          </span>
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatUSD(stats.spent)}
                          {diff !== 0 && (
                            <span
                              className={`ml-1.5 text-[11px] ${
                                diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              ({diff >= 0 ? '+' : ''}
                              {formatUSD(diff)})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-all"
                          style={{
                            width: `${Math.max(4, (stats.spent / maxThemeSpend) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Annual Spend */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">{t('annualLedger', lang)}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('annualLedgerDesc', lang)}</p>
            <div className="mt-4 space-y-3">
              {byYear.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">{t('noOwnedYet', lang)}</p>
              ) : (
                byYear.map(([yr, stats]) => (
                  <div key={yr} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {yr === '__UNKNOWN__' ? t('unknownDateYear', lang) : yr}{' '}
                        <span className="text-slate-400 font-normal">
                          ({stats.boxes} {t('boxesUnit', lang)})
                        </span>
                      </span>
                      <span className="font-semibold text-slate-900">{formatUSD(stats.spent)}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full transition-all"
                        style={{ width: `${Math.max(4, (stats.spent / maxYearSpend) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Top Performers & Best Price-Per-Piece */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('topRoiTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('topRoiDesc', lang)}</p>
              <div className="mt-3 space-y-2">
                {topRoi.length === 0 ? (
                  <p className="text-xs text-slate-400">{t('addMarketHint', lang)}</p>
                ) : (
                  topRoi.map(({ set, roi }) => (
                    <div
                      key={set.id}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                    >
                      <div className="truncate pr-3">
                        <span className="font-mono text-slate-500 mr-1.5">#{set.set_number}</span>
                        <span className="font-medium text-slate-800">{set.name}</span>
                      </div>
                      <span
                        className={`font-semibold shrink-0 ${
                          roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {roi.diff >= 0 ? '+' : ''}
                        {roi.pct.toFixed(1)}% ({roi.diff >= 0 ? '+' : ''}
                        {formatUSD(roi.diff)})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">{t('bestCppTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('bestCppDesc', lang)}</p>
              <div className="mt-3 space-y-2">
                {bestValuePerPiece.length === 0 ? (
                  <p className="text-xs text-slate-400">{t('addPiecesHint2', lang)}</p>
                ) : (
                  bestValuePerPiece.map(({ set, cpp }) => (
                    <div
                      key={set.id}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                    >
                      <div className="truncate pr-3">
                        <span className="font-mono text-slate-500 mr-1.5">#{set.set_number}</span>
                        <span className="font-medium text-slate-800">{set.name}</span>
                      </div>
                      <span className="font-semibold text-slate-700 shrink-0">
                        {cpp.toFixed(1)}¢ / pc
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
