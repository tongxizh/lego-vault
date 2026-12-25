import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Gift, Loader2, Sparkles, Tag, TrendingUp } from 'lucide-react';
import {
  getEffectiveMarketPrice,
  isActiveOwnedCondition,
  isFragmentedChinaStore,
  isFreeCategory,
  type LegoCondition,
  type LegoSet,
} from '../types';
import { calcCentsPerPiece, calcRoi, formatInt, formatUSD } from '../lib/format';
import { labelCondition, labelStore, t, type Lang } from '../lib/i18n';
import { DashboardStats } from './DashboardStats';

interface AnalyticsDashboardProps {
  sets: LegoSet[];
  lang: Lang;
  onNormalizeChinaStores?: () => Promise<void>;
}

const CONDITION_COLORS: Record<string, string> = {
  'Sealed (MISB)': '#F59E0B',
  Built: '#10B981',
  'In Progress': '#0EA5E9',
  Disassembled: '#94A3B8',
};

const STORE_COLORS = [
  '#D01012',
  '#F59E0B',
  '#0EA5E9',
  '#10B981',
  '#6366F1',
  '#EC4899',
  '#14B8A6',
  '#64748B',
];

function compactUSD(v: number): string {
  if (Math.abs(v) >= 1000) {
    const k = v / 1000;
    return `$${k >= 10 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `$${Math.round(v)}`;
}

export default function AnalyticsDashboard({
  sets,
  lang,
  onNormalizeChinaStores,
}: AnalyticsDashboardProps) {
  const [backlogMetric, setBacklogMetric] = useState<'boxes' | 'bricks'>('boxes');
  const [mergingChina, setMergingChina] = useState(false);

  const owned = useMemo(() => sets.filter((s) => isActiveOwnedCondition(s.condition)), [sets]);
  const soldSets = useMemo(() => sets.filter((s) => s.condition === 'Sold'), [sets]);

  // Detect fragmented China store names (e.g., "China", "国内带过来的", "China maybe")
  const fragmentedChinaSets = useMemo(
    () => sets.filter((s) => isFragmentedChinaStore(s.store)),
    [sets]
  );
  const fragmentedChinaLabels = useMemo(
    () => Array.from(new Set(fragmentedChinaSets.map((s) => s.store.trim()))),
    [fragmentedChinaSets]
  );

  // Free / GWP summary
  const { freeBoxes, freeMarketValue } = useMemo(() => {
    const freeOwned = owned.filter((s) => isFreeCategory(s.category) || s.purchase_price === 0);
    return {
      freeBoxes: freeOwned.reduce((acc, s) => acc + s.quantity, 0),
      freeMarketValue: freeOwned.reduce(
        (acc, s) => acc + (getEffectiveMarketPrice(s).price ?? 0) * s.quantity,
        0
      ),
    };
  }, [owned]);

  // Sold archive summary
  const { soldBoxes, soldCost, soldProceeds, realizedPnl } = useMemo(() => {
    const boxes = soldSets.reduce((acc, s) => acc + s.quantity, 0);
    const cost = soldSets.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);
    const proceeds = soldSets.reduce(
      (acc, s) => acc + (s.sold_price ?? s.purchase_price) * s.quantity,
      0
    );
    return { soldBoxes: boxes, soldCost: cost, soldProceeds: proceeds, realizedPnl: proceeds - cost };
  }, [soldSets]);

  // 1. Annual & Cumulative Spend (chronological, unknown dates shown cleanly in subtitle)
  const { annualSeries, unknownDateStats } = useMemo(() => {
    const map: Record<string, { spent: number; boxes: number }> = {};
    let unknownSpent = 0;
    let unknownBoxes = 0;
    for (const s of owned) {
      const spend = s.purchase_price * s.quantity;
      if (!s.purchase_date || s.purchase_date.length < 4) {
        unknownSpent += spend;
        unknownBoxes += s.quantity;
        continue;
      }
      const yr = s.purchase_date.slice(0, 4);
      if (!map[yr]) map[yr] = { spent: 0, boxes: 0 };
      map[yr].spent += spend;
      map[yr].boxes += s.quantity;
    }
    const years = Object.keys(map).sort();
    let running = 0;
    const series = years.map((yr) => {
      const yearly = Number(map[yr].spent.toFixed(2));
      running = Number((running + yearly).toFixed(2));
      return {
        year: yr,
        yearly,
        cumulative: running,
        boxes: map[yr].boxes,
      };
    });
    return {
      annualSeries: series,
      unknownDateStats: { spent: unknownSpent, boxes: unknownBoxes },
    };
  }, [owned]);

  // 2. Collection Status & Build Backlog Donut
  const backlogData = useMemo(() => {
    const activeConditions: LegoCondition[] = [
      'Sealed (MISB)',
      'Built',
      'In Progress',
      'Disassembled',
    ];
    const stats: Record<string, { boxes: number; bricks: number }> = {};
    for (const c of activeConditions) stats[c] = { boxes: 0, bricks: 0 };
    for (const s of owned) {
      if (!stats[s.condition]) stats[s.condition] = { boxes: 0, bricks: 0 };
      stats[s.condition].boxes += s.quantity;
      stats[s.condition].bricks += (s.pieces ?? 0) * s.quantity;
    }
    return activeConditions
      .map((cond) => ({
        condition: cond,
        name: labelCondition(cond, lang),
        boxes: stats[cond].boxes,
        bricks: stats[cond].bricks,
        value: backlogMetric === 'boxes' ? stats[cond].boxes : stats[cond].bricks,
        color: CONDITION_COLORS[cond] || '#64748B',
      }))
      .filter((d) => d.value > 0);
  }, [owned, lang, backlogMetric]);

  const backlogTotal = useMemo(
    () => backlogData.reduce((acc, d) => acc + d.value, 0),
    [backlogData]
  );
  const sealedSharePct = useMemo(() => {
    if (backlogTotal === 0) return 0;
    const sealed = backlogData.find((d) => d.condition === 'Sealed (MISB)');
    return sealed ? (sealed.value / backlogTotal) * 100 : 0;
  }, [backlogData, backlogTotal]);

  // 3. Top Themes: Paid Cost vs. Estimated Market Value
  const themeCompareData = useMemo(() => {
    const map: Record<
      string,
      { spent: number; value: number; boxes: number; pieces: number; pricedCount: number }
    > = {};
    for (const s of owned) {
      const key = s.theme || 'Other';
      if (!map[key]) map[key] = { spent: 0, value: 0, boxes: 0, pieces: 0, pricedCount: 0 };
      const eff = getEffectiveMarketPrice(s).price;
      map[key].spent += s.purchase_price * s.quantity;
      map[key].value += (eff ?? s.purchase_price) * s.quantity;
      map[key].boxes += s.quantity;
      map[key].pieces += (s.pieces ?? 0) * s.quantity;
      if (eff != null) map[key].pricedCount += 1;
    }
    return Object.entries(map)
      .map(([theme, v]) => ({
        theme,
        shortTheme: theme.length > 16 ? `${theme.slice(0, 15)}…` : theme,
        cost: Number(v.spent.toFixed(2)),
        marketValue: Number(v.value.toFixed(2)),
        boxes: v.boxes,
        pieces: v.pieces,
        diff: Number((v.value - v.spent).toFixed(2)),
      }))
      .sort((a, b) => Math.max(b.cost, b.marketValue) - Math.max(a.cost, a.marketValue))
      .slice(0, 8);
  }, [owned]);

  // 4. Price vs. Piece Count Efficiency Scatter Plot (owned paid sets with pieces > 0)
  const { scatterPoints, scatterRefEnd } = useMemo(() => {
    const pts = owned
      .filter((s) => !isFreeCategory(s.category) && s.purchase_price > 0 && (s.pieces ?? 0) > 0)
      .map((s) => {
        const pieces = s.pieces as number;
        const paid = s.purchase_price;
        const cpp = (paid / pieces) * 100;
        const color = cpp <= 8 ? '#10B981' : cpp <= 12 ? '#0EA5E9' : '#F59E0B';
        return {
          id: s.id,
          set_number: s.set_number,
          name: s.name,
          theme: s.theme || 'Other',
          pieces,
          paid: Number(paid.toFixed(2)),
          cpp: Number(cpp.toFixed(1)),
          color,
        };
      });
    const maxPieces = Math.max(...pts.map((p) => p.pieces), 500);
    const maxPaid = Math.max(...pts.map((p) => p.paid), 50);
    // Cap 10¢/brick line cleanly inside the chart box
    const refX = Math.min(maxPieces, maxPaid / 0.1);
    const refY = Number((refX * 0.1).toFixed(2));
    return {
      scatterPoints: pts,
      scatterRefEnd: { x: Math.round(refX), y: refY },
    };
  }, [owned]);

  // 5. MSRP Discount & Deal Hunter Score
  const msrpStats = useMemo(() => {
    const eligible = owned.filter(
      (s) =>
        !isFreeCategory(s.category) &&
        s.purchase_price > 0 &&
        s.retail_price != null &&
        s.retail_price > 0
    );
    const totalMsrp = eligible.reduce((acc, s) => acc + (s.retail_price ?? 0) * s.quantity, 0);
    const totalPaid = eligible.reduce((acc, s) => acc + s.purchase_price * s.quantity, 0);
    const totalSaved = totalMsrp - totalPaid;
    const avgDiscountPct = totalMsrp > 0 ? (totalSaved / totalMsrp) * 100 : 0;

    const topDeals = eligible
      .map((s) => {
        const msrp = s.retail_price as number;
        const saved = (msrp - s.purchase_price) * s.quantity;
        const pct = ((msrp - s.purchase_price) / msrp) * 100;
        return { set: s, msrp, saved, pct };
      })
      .filter((d) => d.saved > 0.01)
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5);

    return {
      count: eligible.length,
      totalMsrp,
      totalPaid,
      totalSaved,
      avgDiscountPct,
      topDeals,
    };
  }, [owned]);

  // 6. Store Share Donut + Ranked Breakdown
  const storeData = useMemo(() => {
    const map: Record<string, { spent: number; boxes: number }> = {};
    for (const s of owned) {
      const key = s.store || 'Other';
      if (!map[key]) map[key] = { spent: 0, boxes: 0 };
      map[key].spent += s.purchase_price * s.quantity;
      map[key].boxes += s.quantity;
    }
    const list = Object.entries(map)
      .map(([store, v]) => ({
        store,
        label: labelStore(store, lang),
        spent: Number(v.spent.toFixed(2)),
        boxes: v.boxes,
      }))
      .sort((a, b) => b.spent - a.spent);
    const total = list.reduce((acc, x) => acc + x.spent, 0);
    return list.map((item, idx) => ({
      ...item,
      pct: total > 0 ? (item.spent / total) * 100 : 0,
      color: STORE_COLORS[idx % STORE_COLORS.length],
    }));
  }, [owned, lang]);

  const maxStoreSpend = storeData[0]?.spent || 1;

  // Leaderboards: Top 5 ROI & Best Price-Per-Piece
  const topRoi = useMemo(
    () =>
      owned
        .map((s) => ({ set: s, roi: calcRoi(s) }))
        .filter(
          (x): x is { set: LegoSet; roi: { diff: number; pct: number; isFree: boolean } } =>
            x.roi !== null && x.roi.pct !== null
        )
        .sort((a, b) => b.roi.pct - a.roi.pct)
        .slice(0, 5),
    [owned]
  );

  const bestValuePerPiece = useMemo(
    () =>
      owned
        .map((s) => ({ set: s, cpp: calcCentsPerPiece(s) }))
        .filter((x): x is { set: LegoSet; cpp: number } => x.cpp !== null)
        .sort((a, b) => a.cpp - b.cpp)
        .slice(0, 5),
    [owned]
  );

  async function handleMergeChina() {
    if (!onNormalizeChinaStores || mergingChina) return;
    setMergingChina(true);
    try {
      await onNormalizeChinaStores();
    } finally {
      setMergingChina(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top 4 KPI Cards */}
      <DashboardStats sets={sets} lang={lang} />

      {/* Smart 1-Click China Store Cleanup Banner */}
      {fragmentedChinaSets.length > 0 && onNormalizeChinaStores && (
        <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs text-amber-950 space-y-0.5">
              <p className="font-semibold">
                {lang === 'zh'
                  ? `检测到 ${fragmentedChinaSets.length} 条零散的国内购买渠道记录`
                  : `Detected ${fragmentedChinaSets.length} fragmented China store entries`}
              </p>
              <p className="text-amber-800">
                {fragmentedChinaLabels.map((lbl) => `“${lbl}”`).join(' · ')} →{' '}
                <strong>{labelStore('China Online Stores', lang)}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={mergingChina}
            onClick={handleMergeChina}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60 shrink-0"
          >
            {mergingChina ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#FFD500]" />
            )}
            <span>{t('mergeChinaStoresBtn', lang)}</span>
          </button>
        </div>
      )}

      {/* GWP & Sold Summary Banners */}
      {(freeBoxes > 0 || soldSets.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {freeBoxes > 0 && (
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

          {soldSets.length > 0 && (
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
        </div>
      )}

      {/* Row 1: Annual & Cumulative Spend + Build Backlog Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Annual & Cumulative Spend */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('annualLedger', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('annualLedgerDesc', lang)}</p>
            </div>
            {unknownDateStats.boxes > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                +{formatUSD(unknownDateStats.spent)} ({unknownDateStats.boxes}{' '}
                {t('boxesUnit', lang)}) · {t('unknownDateYear', lang)}
              </span>
            )}
          </div>

          <div className="mt-4 h-64 w-full">
            {annualSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('noOwnedYet', lang)}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={annualSeries}
                  margin={{ top: 10, right: 8, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cumSpendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D01012" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#D01012" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tickFormatter={compactUSD}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={compactUSD}
                    tick={{ fontSize: 11, fill: '#D01012' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0]?.payload as {
                        yearly: number;
                        cumulative: number;
                        boxes: number;
                      };
                      return (
                        <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-1">
                          <div className="font-bold text-slate-900">
                            {label} · {row.boxes} {t('boxesUnit', lang)}
                          </div>
                          <div className="flex items-center justify-between gap-4 text-sky-700">
                            <span>{lang === 'zh' ? '当年消费' : 'Yearly Spend'}</span>
                            <span className="font-semibold">{formatUSD(row.yearly)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-[#D01012]">
                            <span>{lang === 'zh' ? '历史累计' : 'Cumulative'}</span>
                            <span className="font-semibold">{formatUSD(row.cumulative)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="yearly"
                    name={lang === 'zh' ? '当年花费' : 'Yearly Spend'}
                    fill="#0EA5E9"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="cumulative"
                    name={lang === 'zh' ? '累计投入' : 'Cumulative Total'}
                    stroke="#D01012"
                    strokeWidth={2.5}
                    fill="url(#cumSpendGrad)"
                    dot={{ r: 3.5, fill: '#D01012', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Collection Status & Build Backlog Donut */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('backlogTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('backlogDesc', lang)}</p>
            </div>
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setBacklogMetric('boxes')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  backlogMetric === 'boxes'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t('byBoxes', lang)}
              </button>
              <button
                type="button"
                onClick={() => setBacklogMetric('bricks')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  backlogMetric === 'bricks'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t('byBricks', lang)}
              </button>
            </div>
          </div>

          {backlogData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              {t('noOwnedYet', lang)}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={backlogData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2.5}
                      stroke="none"
                    >
                      {backlogData.map((entry) => (
                        <Cell key={entry.condition} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as {
                          name: string;
                          boxes: number;
                          bricks: number;
                          value: number;
                        };
                        const pct = backlogTotal > 0 ? (d.value / backlogTotal) * 100 : 0;
                        return (
                          <div className="bg-white/95 border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-0.5">
                            <div className="font-bold text-slate-900">
                              {d.name} ({pct.toFixed(1)}%)
                            </div>
                            <div className="text-slate-600">
                              {formatInt(d.boxes)} {t('boxesUnit', lang)} · {formatInt(d.bricks)} pcs
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-extrabold text-slate-900 leading-none">
                    {sealedSharePct.toFixed(0)}%
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 mt-1">
                    {lang === 'zh' ? '全新未拆堆积' : 'Sealed Backlog'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {backlogData.map((d) => {
                  const pct = backlogTotal > 0 ? (d.value / backlogTotal) * 100 : 0;
                  return (
                    <div
                      key={d.condition}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/80 border border-slate-100 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: d.color }}
                        />
                        <span className="font-semibold text-slate-800 truncate">{d.name}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-slate-900">
                          {backlogMetric === 'boxes'
                            ? `${formatInt(d.boxes)} ${t('boxesUnit', lang)}`
                            : `${formatInt(d.bricks)} pcs`}
                        </div>
                        <div className="text-[10px] text-slate-500">{pct.toFixed(1)}%</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Theme Cost vs Market Value + Price vs Piece Count Scatter */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 3: Top Themes Cost vs Est. Market Value */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900">{t('themeCompareTitle', lang)}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{t('themeCompareDesc', lang)}</p>
          <div className="mt-4 h-72 w-full">
            {themeCompareData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('noOwnedYet', lang)}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={themeCompareData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  barGap={3}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={compactUSD}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortTheme"
                    width={112}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as {
                        theme: string;
                        cost: number;
                        marketValue: number;
                        boxes: number;
                        pieces: number;
                        diff: number;
                      };
                      const roiPct = d.cost > 0 ? (d.diff / d.cost) * 100 : 0;
                      return (
                        <div className="bg-white/95 border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-1">
                          <div className="font-bold text-slate-900">
                            {d.theme} ({d.boxes} · {formatInt(d.pieces)} pcs)
                          </div>
                          <div className="flex justify-between gap-4 text-slate-600">
                            <span>{lang === 'zh' ? '买入成本' : 'Paid Cost'}</span>
                            <span className="font-semibold">{formatUSD(d.cost)}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-emerald-700">
                            <span>{lang === 'zh' ? '估算市值' : 'Est. Value'}</span>
                            <span className="font-semibold">{formatUSD(d.marketValue)}</span>
                          </div>
                          {d.diff !== 0 && (
                            <div
                              className={`flex justify-between gap-4 font-semibold pt-0.5 border-t border-slate-100 ${
                                d.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              <span>{lang === 'zh' ? '盈亏' : 'Gain'}</span>
                              <span>
                                {d.diff >= 0 ? '+' : ''}
                                {formatUSD(d.diff)} ({d.diff >= 0 ? '+' : ''}
                                {roiPct.toFixed(1)}%)
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                  />
                  <Bar
                    dataKey="cost"
                    name={lang === 'zh' ? '买入成本' : 'Paid Cost'}
                    fill="#94A3B8"
                    radius={[0, 4, 4, 0]}
                    barSize={11}
                  />
                  <Bar
                    dataKey="marketValue"
                    name={lang === 'zh' ? '估算现值' : 'Est. Market Value'}
                    fill="#10B981"
                    radius={[0, 4, 4, 0]}
                    barSize={11}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 4: Price vs Piece Count Efficiency Scatter Plot */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('scatterTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('scatterDesc', lang)}</p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> ≤8¢
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-500" /> 8–12¢
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> &gt;12¢
              </span>
            </div>
          </div>

          <div className="mt-4 h-72 w-full">
            {scatterPoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('addPiecesHint2', lang)}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="pieces"
                    name={lang === 'zh' ? '零件数' : 'Pieces'}
                    tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="number"
                    dataKey="paid"
                    name={lang === 'zh' ? '实付 ($)' : 'Paid ($)'}
                    tickFormatter={compactUSD}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine
                    segment={[
                      { x: 0, y: 0 },
                      { x: scatterRefEnd.x, y: scatterRefEnd.y },
                    ]}
                    stroke="#D01012"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: '10¢/pc',
                      position: 'insideTopRight',
                      fill: '#D01012',
                      fontSize: 10,
                      fontWeight: 600,
                    }}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: '#94A3B8' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as {
                        set_number: string;
                        name: string;
                        theme: string;
                        pieces: number;
                        paid: number;
                        cpp: number;
                      };
                      return (
                        <div className="bg-white/95 border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-0.5 max-w-[230px]">
                          <div className="font-bold text-slate-900 truncate">
                            #{pt.set_number} {pt.name}
                          </div>
                          <div className="text-[11px] text-slate-500">{pt.theme}</div>
                          <div className="pt-1 flex items-center justify-between gap-3">
                            <span className="text-slate-600">{formatInt(pt.pieces)} pcs</span>
                            <span className="font-bold text-slate-900">{formatUSD(pt.paid)}</span>
                          </div>
                          <div
                            className={`text-[11px] font-semibold ${
                              pt.cpp <= 10 ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          >
                            {pt.cpp.toFixed(1)}¢ / brick
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterPoints} name="Owned Sets">
                    {scatterPoints.map((pt) => (
                      <Cell key={pt.id} fill={pt.color} fillOpacity={0.82} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: MSRP Deal Hunter Score + Store Share Donut & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 5: MSRP Discount & Deal Hunter Score */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('msrpSavingsTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('msrpSavingsDesc', lang)}</p>
            </div>
            <Tag className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          </div>

          {msrpStats.count === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-400 text-center">
              {t('noMsrpHint', lang)}
            </div>
          ) : (
            <div className="mt-4 space-y-4 flex-1 flex flex-col">
              {/* Headline savings summary */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3">
                  <div className="text-[11px] font-medium text-emerald-800">
                    {t('totalSavedVsMsrp', lang)}
                  </div>
                  <div
                    className={`mt-1 text-xl font-extrabold ${
                      msrpStats.totalSaved >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {msrpStats.totalSaved >= 0 ? '+' : ''}
                    {formatUSD(msrpStats.totalSaved)}
                  </div>
                  <div className="text-[11px] text-emerald-700/80 mt-0.5">
                    {msrpStats.count} {t('setsUnit', lang)} · MSRP {formatUSD(msrpStats.totalMsrp)}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <div className="text-[11px] font-medium text-slate-600">
                    {lang === 'zh' ? '综合折扣力度' : 'Average Discount'}
                  </div>
                  <div
                    className={`mt-1 text-xl font-extrabold ${
                      msrpStats.avgDiscountPct >= 0 ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    {msrpStats.avgDiscountPct >= 0 ? '-' : '+'}
                    {Math.abs(msrpStats.avgDiscountPct).toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {t('avgDiscountOff', lang)}
                  </div>
                </div>
              </div>

              {/* Top 5 Discounts */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-700">{t('topDealsTitle', lang)}</h4>
                {msrpStats.topDeals.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {lang === 'zh'
                      ? '目前记录的套装均以官价或高于官价购入。'
                      : 'All tracked sets were bought at or above MSRP.'}
                  </p>
                ) : (
                  msrpStats.topDeals.map(({ set, msrp, saved, pct }) => (
                    <div key={set.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="truncate">
                          <span className="font-mono text-slate-400 mr-1.5">#{set.set_number}</span>
                          <span className="font-medium text-slate-800">{set.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            -{pct.toFixed(0)}%
                          </span>
                          <span className="font-semibold text-emerald-700">
                            {lang === 'zh' ? '省' : 'Save'} {formatUSD(saved)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(8, pct * 2))}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatUSD(set.purchase_price)} / {formatUSD(msrp)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Chart 6: Spending by Store / Channel Donut + Ranked Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900">{t('spendByStore', lang)}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{t('spendByStoreDesc', lang)}</p>

          {storeData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-slate-400">
              {t('noOwnedYet', lang)}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-4 items-center flex-1">
              <div className="sm:col-span-2 h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={storeData.filter((s) => s.spent > 0)}
                      dataKey="spent"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {storeData
                        .filter((s) => s.spent > 0)
                        .map((entry) => (
                          <Cell key={entry.store} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as {
                          label: string;
                          spent: number;
                          boxes: number;
                          pct: number;
                        };
                        return (
                          <div className="bg-white/95 border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-0.5">
                            <div className="font-bold text-slate-900">{d.label}</div>
                            <div className="text-slate-600">
                              {formatUSD(d.spent)} ({d.pct.toFixed(1)}%) · {d.boxes}{' '}
                              {t('boxesUnit', lang)}
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-3 space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {storeData.map((item) => (
                  <div key={item.store} className="space-y-1">
                    <div className="flex justify-between items-baseline text-xs gap-2">
                      <span className="font-medium text-slate-800 truncate flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.label}</span>
                        <span className="text-slate-400 font-normal shrink-0">({item.boxes})</span>
                      </span>
                      <span className="font-semibold text-slate-900 shrink-0">
                        {formatUSD(item.spent)}
                        <span className="text-[10px] font-normal text-slate-400 ml-1">
                          {item.pct.toFixed(0)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, (item.spent / maxStoreSpend) * 100)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Top 5 ROI Performers & Best Price-Per-Piece Deals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('topRoiTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('topRoiDesc', lang)}</p>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-3 space-y-2">
            {topRoi.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">{t('addMarketHint', lang)}</p>
            ) : (
              topRoi.map(({ set, roi }, idx) => (
                <div
                  key={set.id}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0 gap-2"
                >
                  <div className="truncate flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-500 font-bold text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-mono text-slate-500">#{set.set_number}</span>
                    <span className="font-medium text-slate-800 truncate">{set.name}</span>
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

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('bestCppTitle', lang)}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('bestCppDesc', lang)}</p>
            </div>
            <Award className="w-4 h-4 text-amber-500 shrink-0" />
          </div>
          <div className="mt-3 space-y-2">
            {bestValuePerPiece.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">{t('addPiecesHint2', lang)}</p>
            ) : (
              bestValuePerPiece.map(({ set, cpp }, idx) => (
                <div
                  key={set.id}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0 gap-2"
                >
                  <div className="truncate flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-500 font-bold text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-mono text-slate-500">#{set.set_number}</span>
                    <span className="font-medium text-slate-800 truncate">{set.name}</span>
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
  );
}
