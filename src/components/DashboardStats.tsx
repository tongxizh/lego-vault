import { Box, DollarSign, Gift, Layers, TrendingDown, TrendingUp } from 'lucide-react';
import {
  getEffectiveMarketPrice,
  isActiveOwnedCondition,
  isFreeCategory,
  type LegoSet,
} from '../types';
import { calcCentsPerPiece, calcRoi, formatInt, formatUSD } from '../lib/format';

interface DashboardStatsProps {
  sets: LegoSet[];
  compact?: boolean;
}

export function DashboardStats({ sets, compact = false }: DashboardStatsProps) {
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
  const totalMarketValue = owned.reduce(
    (acc, s) => acc + (getEffectiveMarketPrice(s).price ?? s.purchase_price) * s.quantity,
    0
  );
  const pnl = totalMarketValue - totalSpent;
  const pnlPct = totalSpent > 0 ? (pnl / totalSpent) * 100 : 0;
  const avgCentsPerPiece = totalPieces > 0 ? (totalSpent / totalPieces) * 100 : null;
  const trackedMarketCount = owned.filter((s) => getEffectiveMarketPrice(s).price != null).length;

  // Grouped breakdowns for Analytics mode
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
      const yr = s.purchase_date ? s.purchase_date.slice(0, 4) : 'Unknown';
      if (!acc[yr]) acc[yr] = { spent: 0, boxes: 0 };
      acc[yr].spent += s.purchase_price * s.quantity;
      acc[yr].boxes += s.quantity;
      return acc;
    }, {})
  ).sort((a, b) => b[0].localeCompare(a[0]));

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
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Owned Sets</span>
            <Box className="w-4 h-4 text-[#D01012]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {formatInt(totalBoxes)}
            </span>
            <span className="text-xs text-slate-500">
              {owned.length === totalBoxes ? 'sets' : `boxes (${owned.length} unique)`}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {freeBoxes > 0
              ? `Includes ${freeBoxes} GWP / Free`
              : soldBoxes > 0
              ? `${soldBoxes} sold (${realizedPnl >= 0 ? '+' : ''}${formatUSD(realizedPnl)})`
              : wishlistCount > 0
              ? `+ ${wishlistCount} on wishlist`
              : 'Active inventory'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Spent</span>
            <DollarSign className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {formatUSD(totalSpent)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Avg {paidBoxes > 0 ? formatUSD(totalSpent / paidBoxes) : '$0.00'} / paid box
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Est. Market Value</span>
            {pnl >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {formatUSD(totalMarketValue)}
          </div>
          <p className="mt-1 text-xs font-medium flex items-center gap-1">
            <span className={pnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
              {pnl >= 0 ? '+' : ''}
              {formatUSD(pnl)} ({pnl >= 0 ? '+' : ''}
              {pnlPct.toFixed(1)}%)
            </span>
            <span className="text-slate-400 font-normal">
              · {trackedMarketCount}/{owned.length} priced
            </span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Bricks</span>
            <Layers className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {formatInt(totalPieces)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {avgCentsPerPiece != null
              ? `${avgCentsPerPiece.toFixed(1)}¢ / piece avg`
              : 'Add piece counts to track ¢/pc'}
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
                GWP & Free Bonus Collection ({freeBoxes} {freeBoxes === 1 ? 'set' : 'sets'})
              </h3>
              <p className="text-xs text-rose-700 mt-0.5">
                Estimated market value earned from $0 GWPs, Insiders Rewards & Gifts
              </p>
            </div>
          </div>
          <div className="text-lg font-bold text-emerald-700">
            +{formatUSD(freeMarketValue)}
          </div>
        </div>
      )}

      {/* Realized P&L Summary Banner for Sold Sets (Analytics view) */}
      {!compact && soldSets.length > 0 && (
        <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-indigo-950">
              Sold Archive & Realized P&L ({soldBoxes} {soldBoxes === 1 ? 'box' : 'boxes'})
            </h3>
            <p className="text-xs text-indigo-700 mt-0.5">
              Original Cost: {formatUSD(soldCost)} · Total Proceeds: {formatUSD(soldProceeds)}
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
            <h3 className="text-sm font-semibold text-slate-900">Spending by Store / Channel</h3>
            <p className="text-xs text-slate-500 mt-0.5">Where your LEGO budget goes (owned sets)</p>
            <div className="mt-4 space-y-3">
              {byStore.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">No owned sets yet.</p>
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
            <h3 className="text-sm font-semibold text-slate-900">Collection by Theme</h3>
            <p className="text-xs text-slate-500 mt-0.5">Cost basis vs. estimated market value</p>
            <div className="mt-4 space-y-3">
              {byTheme.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">No owned sets yet.</p>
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
            <h3 className="text-sm font-semibold text-slate-900">Annual Purchase Ledger</h3>
            <p className="text-xs text-slate-500 mt-0.5">Total USD spent grouped by purchase year</p>
            <div className="mt-4 space-y-3">
              {byYear.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center">No purchase history yet.</p>
              ) : (
                byYear.map(([yr, stats]) => (
                  <div key={yr} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {yr} <span className="text-slate-400 font-normal">({stats.boxes} boxes)</span>
                      </span>
                      <span className="font-semibold text-slate-900">{formatUSD(stats.spent)}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full"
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
              <h3 className="text-sm font-semibold text-slate-900">Top ROI Performers</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sets with highest market gain vs. your purchase price
              </p>
              <div className="mt-3 space-y-2">
                {topRoi.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Add market prices to your sets to see ROI rankings.
                  </p>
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
              <h3 className="text-sm font-semibold text-slate-900">Best Price-per-Piece Deals</h3>
              <p className="text-xs text-slate-500 mt-0.5">Lowest cents per brick paid</p>
              <div className="mt-3 space-y-2">
                {bestValuePerPiece.length === 0 ? (
                  <p className="text-xs text-slate-400">Add piece counts to track value efficiency.</p>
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
