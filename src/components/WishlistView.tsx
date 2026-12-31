import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Heart,
  Layers,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { isActiveOwnedCondition, type LegoSet, type LegoSetInput } from '../types';
import {
  COLLECTOR_SERIES,
  fetchSeriesCatalog,
  type SeriesCatalogItem,
  type SeriesCatalogResponse,
  type SeriesId,
} from '../lib/seriesCatalog';
import { getMarketPriceLinks, normalizeSetNumber } from '../lib/marketLinks';
import { fetchLiveMarketPrice } from '../lib/marketPrice';
import { formatInt, formatUSD } from '../lib/format';
import { labelCondition, t, type Lang } from '../lib/i18n';

interface WishlistViewProps {
  sets: LegoSet[];
  lang: Lang;
  onAddWishlist: () => void;
  onEditWishlist: (set: LegoSet) => void;
  onEditOwned: (set: LegoSet) => void;
  onQuickAddToWishlist: (item: SeriesCatalogItem) => Promise<void>;
  onMarkAsPurchased: (set: LegoSet) => void;
  onDelete: (id: string) => Promise<void>;
  onToggleWatch: (set: LegoSet) => Promise<void>;
  onRefreshWishlistPrices: () => Promise<void>;
  refreshingWishlist: boolean;
  refreshWishlistProgress: { done: number; total: number } | null;
  onUpdateWishlistSet: (input: LegoSetInput) => Promise<void>;
}

type WishlistSubTab = 'wishlist' | 'series';
type SeriesStatusFilter = 'all' | 'owned' | 'wishlist' | 'missing';

export function WishlistView({
  sets,
  lang,
  onAddWishlist,
  onEditWishlist,
  onEditOwned,
  onQuickAddToWishlist,
  onMarkAsPurchased,
  onDelete,
  onToggleWatch,
  onRefreshWishlistPrices,
  refreshingWishlist,
  refreshWishlistProgress,
  onUpdateWishlistSet,
}: WishlistViewProps) {
  const [subTab, setSubTab] = useState<WishlistSubTab>('wishlist');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [fetchingId, setFetchingId] = useState<string | null>(null);

  // Series Checklist state
  const [activeSeriesId, setActiveSeriesId] = useState<SeriesId>('modular');
  const [seriesStatusFilter, setSeriesStatusFilter] = useState<SeriesStatusFilter>('all');
  const [catalogMap, setCatalogMap] = useState<Partial<Record<SeriesId, SeriesCatalogResponse>>>({});
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [addingSetNumber, setAddingSetNumber] = useState<string | null>(null);

  const wishlistSets = useMemo(
    () =>
      sets
        .filter((s) => s.condition === 'Wishlist')
        .sort((a, b) => (b.release_year ?? 0) - (a.release_year ?? 0)),
    [sets]
  );

  // Fast base-number lookup maps across user's entire vault
  const { ownedByBase, wishlistByBase } = useMemo(() => {
    const ownedMap = new Map<string, LegoSet>();
    const wishMap = new Map<string, LegoSet>();
    for (const s of sets) {
      const base = normalizeSetNumber(s.set_number).base;
      if (!base) continue;
      if (isActiveOwnedCondition(s.condition) && !ownedMap.has(base)) {
        ownedMap.set(base, s);
      } else if (s.condition === 'Wishlist' && !wishMap.has(base)) {
        wishMap.set(base, s);
      }
    }
    return { ownedByBase: ownedMap, wishlistByBase: wishMap };
  }, [sets]);

  const filteredWishlist = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return wishlistSets;
    return wishlistSets.filter(
      (s) =>
        s.set_number.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.theme.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q)
    );
  }, [wishlistSets, search]);

  // Wishlist KPI totals
  const wishlistStats = useMemo(() => {
    let estNew = 0;
    let newCount = 0;
    let estUsed = 0;
    let usedCount = 0;
    let bricks = 0;
    for (const s of wishlistSets) {
      const n = s.market_price_new ?? s.market_price;
      if (n != null) {
        estNew += n;
        newCount++;
      }
      if (s.market_price_used != null) {
        estUsed += s.market_price_used;
        usedCount++;
      }
      bricks += s.pieces ?? 0;
    }
    return { count: wishlistSets.length, estNew, newCount, estUsed, usedCount, bricks };
  }, [wishlistSets]);

  // Load active collector series when user switches to Series Checklist
  useEffect(() => {
    if (subTab !== 'series') return;
    if (catalogMap[activeSeriesId]) return;
    let cancelled = false;
    setLoadingSeries(true);
    fetchSeriesCatalog(activeSeriesId)
      .then((res) => {
        if (!cancelled) {
          setCatalogMap((prev) => ({ ...prev, [activeSeriesId]: res }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSeries(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, activeSeriesId, catalogMap]);

  async function handleForceRefreshSeries() {
    setLoadingSeries(true);
    try {
      const res = await fetchSeriesCatalog(activeSeriesId, true);
      setCatalogMap((prev) => ({ ...prev, [activeSeriesId]: res }));
    } finally {
      setLoadingSeries(false);
    }
  }

  async function handleFetchSingleWishlistPrice(set: LegoSet) {
    if (fetchingId) return;
    setFetchingId(set.id);
    try {
      const data = await fetchLiveMarketPrice(set.set_number);
      const today = new Date().toISOString().slice(0, 10);
      const nextNew = data.market_price_new ?? set.market_price_new;
      const nextUsed = data.market_price_used ?? set.market_price_used;
      await onUpdateWishlistSet({
        ...set,
        retail_price: set.retail_price ?? data.retail_price_usd,
        market_price_new: nextNew,
        market_price_used: nextUsed,
        market_price: nextNew ?? nextUsed,
        market_price_updated_at: today,
        price_source: data.price_source || 'BrickVault + BrickOwl',
      });
    } catch {
      // Silently ignore or user can open edit modal to inspect exact error
    } finally {
      setFetchingId(null);
    }
  }

  async function handleQuickAdd(item: SeriesCatalogItem) {
    if (addingSetNumber) return;
    setAddingSetNumber(item.set_number);
    try {
      await onQuickAddToWishlist(item);
    } finally {
      setAddingSetNumber(null);
    }
  }

  const activeSeriesDef =
    COLLECTOR_SERIES.find((s) => s.id === activeSeriesId) || COLLECTOR_SERIES[0];
  const activeCatalog = catalogMap[activeSeriesId];
  const catalogItems = activeCatalog?.sets ?? activeSeriesDef.fallbackSets;

  const seriesRows = useMemo(() => {
    return catalogItems.map((item) => {
      const base = normalizeSetNumber(item.set_number).base;
      const ownedSet = ownedByBase.get(base) ?? null;
      const wishSet = wishlistByBase.get(base) ?? null;
      const status: 'owned' | 'wishlist' | 'missing' = ownedSet
        ? 'owned'
        : wishSet
        ? 'wishlist'
        : 'missing';
      return { item, ownedSet, wishSet, status };
    });
  }, [catalogItems, ownedByBase, wishlistByBase]);

  const seriesCounts = useMemo(() => {
    let owned = 0;
    let wishlist = 0;
    let missing = 0;
    for (const r of seriesRows) {
      if (r.status === 'owned') owned++;
      else if (r.status === 'wishlist') wishlist++;
      else missing++;
    }
    const total = seriesRows.length;
    const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
    return { total, owned, wishlist, missing, pct };
  }, [seriesRows]);

  const visibleSeriesRows = useMemo(() => {
    if (seriesStatusFilter === 'all') return seriesRows;
    return seriesRows.filter((r) => r.status === seriesStatusFilter);
  }, [seriesRows, seriesStatusFilter]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Sub-Tab Switcher: My Wishlist vs Series Checklist */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-slate-200/80 p-1 rounded-2xl shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('wishlist')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              subTab === 'wishlist'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${subTab === 'wishlist' ? 'fill-white' : ''}`} />
            <span>
              {t('myWishlistSubtab', lang)} ({wishlistSets.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('series')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              subTab === 'series'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>{t('seriesChecklistSubtab', lang)}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddWishlist}
          className="sm:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addWishlist', lang)}</span>
        </button>
      </div>

      {subTab === 'wishlist' ? (
        <>
          {/* Wishlist KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>{t('wishlistTab', lang)}</span>
                <Heart className="w-4 h-4 text-rose-500 fill-rose-100 shrink-0" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-bold text-slate-900">
                  {formatInt(wishlistStats.count)}
                </span>
                <span className="text-xs text-slate-500">{t('setsUnit', lang)}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {lang === 'zh' ? '独立追踪，不计入库存花费' : 'Tracked separately from inventory'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>{t('estNewBudget', lang)}</span>
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
                {wishlistStats.newCount > 0 ? formatUSD(wishlistStats.estNew) : '—'}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {wishlistStats.newCount}/{wishlistStats.count} {t('setsPriced', lang)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>{t('estUsedBudget', lang)}</span>
                <ShoppingBag className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
                {wishlistStats.usedCount > 0 ? formatUSD(wishlistStats.estUsed) : '—'}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {wishlistStats.usedCount}/{wishlistStats.count} {t('setsPriced', lang)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>{t('totalBricks', lang)}</span>
                <Layers className="w-4 h-4 text-sky-600 shrink-0" />
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900">
                {formatInt(wishlistStats.bricks)}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {lang === 'zh' ? '心愿单总零件规模' : 'Total pieces on wishlist'}
              </p>
            </div>
          </div>

          {/* Search & Batch Refresh Toolbar */}
          {wishlistSets.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-xs flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchPlaceholder', lang)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={refreshingWishlist}
                onClick={onRefreshWishlistPrices}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-xs disabled:opacity-60 shrink-0"
              >
                {refreshingWishlist ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>
                  {refreshingWishlist && refreshWishlistProgress
                    ? `${t('refreshingPrices', lang)} ${refreshWishlistProgress.done}/${refreshWishlistProgress.total}...`
                    : `${t('refreshWishlistPrices', lang)} (${wishlistSets.length})`}
                </span>
              </button>
            </div>
          )}

          {/* Wishlist Grid or Empty State */}
          {filteredWishlist.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 px-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
                <Heart className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-slate-800">
                {wishlistSets.length === 0 ? t('wishlistEmptyTitle', lang) : t('noMatches', lang)}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {wishlistSets.length === 0 ? t('wishlistEmptyDesc', lang) : t('noMatchesDesc', lang)}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onAddWishlist}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  {t('addWishlist', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('series')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <ListChecks className="w-4 h-4" />
                  {t('seriesChecklistSubtab', lang)}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredWishlist.map((set) => {
                const links = getMarketPriceLinks(set.set_number, set.name);
                const isFetchingThis = fetchingId === set.id;
                return (
                  <div
                    key={set.id}
                    className="bg-white rounded-2xl border border-rose-200/80 shadow-xs hover:shadow-md transition-shadow flex flex-col overflow-hidden"
                  >
                    {/* Box Art */}
                    <div
                      onClick={() => onEditWishlist(set)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') onEditWishlist(set);
                      }}
                      className="relative h-44 bg-slate-100/70 flex items-center justify-center p-4 border-b border-slate-100 cursor-pointer group/img"
                    >
                      {set.image_url ? (
                        <img
                          src={set.image_url}
                          alt={set.name}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain group-hover/img:scale-[1.03] transition-transform"
                        />
                      ) : (
                        <div className="w-16 h-10 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center font-mono font-bold text-rose-700 text-sm">
                          #{set.set_number}
                        </div>
                      )}

                      <span className="absolute top-3 left-3 bg-slate-900/85 text-white text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full">
                        #{set.set_number}
                      </span>

                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                        <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                        {t('wishlistTab', lang)}
                      </span>
                    </div>

                    {/* Body */}
                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-1.5">
                          <h3
                            onClick={() => onEditWishlist(set)}
                            className="font-semibold text-slate-900 leading-snug line-clamp-2 cursor-pointer hover:text-rose-600 transition-colors"
                          >
                            {set.name}
                          </h3>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {confirmDeleteId === set.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDelete(set.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold"
                                >
                                  {t('delete', lang)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-1 text-[11px] text-slate-500"
                                >
                                  {t('cancel', lang)}
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void onToggleWatch(set)}
                                  className={`p-1.5 rounded-lg transition-colors ${
                                    set.is_watched
                                      ? 'text-amber-500 hover:bg-amber-50'
                                      : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100'
                                  }`}
                                  title={t('watchLabel', lang)}
                                >
                                  <Star
                                    className={`w-4 h-4 ${set.is_watched ? 'fill-amber-400' : ''}`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditWishlist(set)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                  title="Edit"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(set.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-slate-700">{set.theme}</span>
                          {set.release_year && <span>· {set.release_year}</span>}
                          {set.pieces && <span>· {formatInt(set.pieces)} pcs</span>}
                          {set.retail_price != null && (
                            <span className="text-slate-400">
                              · MSRP {formatUSD(set.retail_price)}
                            </span>
                          )}
                        </p>
                      </div>

                      {/* Dual Market Prices (New vs Used) */}
                      <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[11px]">
                            {t('marketNew', lang)}
                          </span>
                          <span className="font-bold text-slate-900 text-sm">
                            {formatUSD(set.market_price_new ?? set.market_price)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400 block text-[11px]">
                            {t('marketUsed', lang)}
                          </span>
                          <span className="font-bold text-emerald-700 text-sm">
                            {formatUSD(set.market_price_used)}
                          </span>
                        </div>
                      </div>

                      {/* Quick Live Price Fetch & External Market Links */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <button
                          type="button"
                          disabled={isFetchingThis}
                          onClick={() => void handleFetchSingleWishlistPrice(set)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold disabled:opacity-60"
                        >
                          {isFetchingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>{isFetchingThis ? '...' : t('fetchLivePrice', lang)}</span>
                        </button>
                        <div className="flex items-center gap-1">
                          {links.slice(0, 3).map((link) => (
                            <a
                              key={link.label}
                              href={link.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium"
                            >
                              {link.label.split(' ')[0]}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      </div>

                      {set.notes && (
                        <p className="text-xs text-slate-500 line-clamp-2 italic border-l-2 border-rose-200 pl-2">
                          {set.notes}
                        </p>
                      )}

                      {/* 1-Click Mark as Purchased -> Promote into Collection */}
                      <button
                        type="button"
                        onClick={() => onMarkAsPurchased(set)}
                        className="mt-auto w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{t('markAsPurchased', lang)}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* ==================== SERIES CHECKLIST SUB-TAB ==================== */
        <div className="space-y-4">
          {/* Series Selector Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {COLLECTOR_SERIES.map((series) => {
              const active = series.id === activeSeriesId;
              return (
                <button
                  key={series.id}
                  type="button"
                  onClick={() => {
                    setActiveSeriesId(series.id);
                    setSeriesStatusFilter('all');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'zh' ? series.titleZh : series.titleEn}
                </button>
              );
            })}
          </div>

          {/* Series Progress Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {lang === 'zh' ? activeSeriesDef.titleZh : activeSeriesDef.titleEn}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      activeSeriesDef.autoUpdates
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {activeSeriesDef.autoUpdates
                      ? t('seriesAutoSyncBadge', lang)
                      : t('seriesCuratedBadge', lang)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'zh' ? activeSeriesDef.subtitleZh : activeSeriesDef.subtitleEn}
                </p>
              </div>

              <button
                type="button"
                disabled={loadingSeries}
                onClick={() => void handleForceRefreshSeries()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSeries ? 'animate-spin' : ''}`} />
                <span>{lang === 'zh' ? '同步最新清单' : 'Sync Catalog'}</span>
              </button>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  {lang === 'zh'
                    ? `已收集 ${seriesCounts.owned} / ${seriesCounts.total} 盒 (${seriesCounts.pct}%)`
                    : `${seriesCounts.owned} of ${seriesCounts.total} Collected (${seriesCounts.pct}%)`}
                </span>
                <span className="text-slate-500">
                  {seriesCounts.wishlist > 0 &&
                    `${seriesCounts.wishlist} ${t('seriesInWishlist', lang)} · `}
                  {seriesCounts.missing} {t('seriesMissing', lang)}
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${(seriesCounts.owned / Math.max(1, seriesCounts.total)) * 100}%` }}
                />
                <div
                  className="h-full bg-rose-400 transition-all"
                  style={{
                    width: `${(seriesCounts.wishlist / Math.max(1, seriesCounts.total)) * 100}%`,
                  }}
                />
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `${t('allQuick', lang)} (${seriesCounts.total})` },
                  { id: 'owned', label: `✓ ${t('seriesOwned', lang)} (${seriesCounts.owned})` },
                  {
                    id: 'wishlist',
                    label: `♥ ${t('seriesInWishlist', lang)} (${seriesCounts.wishlist})`,
                  },
                  { id: 'missing', label: `${t('seriesMissing', lang)} (${seriesCounts.missing})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSeriesStatusFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    seriesStatusFilter === pill.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Series Visual Checklist Grid */}
          {loadingSeries && !activeCatalog ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#D01012]" />
              <span>
                {lang === 'zh'
                  ? '正在从 Rebrickable 同步最新系列清单...'
                  : 'Syncing latest catalog from Rebrickable...'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
              {visibleSeriesRows.map(({ item, ownedSet, wishSet, status }) => {
                const displayImg = ownedSet?.image_url || wishSet?.image_url || item.image_url;
                const isAddingThis = addingSetNumber === item.set_number;

                return (
                  <div
                    key={item.set_number}
                    className={`rounded-2xl border overflow-hidden flex flex-col transition-all ${
                      status === 'owned'
                        ? 'bg-white border-emerald-300 shadow-xs'
                        : status === 'wishlist'
                        ? 'bg-white border-rose-300 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200/80'
                    }`}
                  >
                    {/* Thumbnail */}
                    <div
                      onClick={() => {
                        if (ownedSet) onEditOwned(ownedSet);
                        else if (wishSet) onEditWishlist(wishSet);
                      }}
                      className={`relative h-36 sm:h-40 flex items-center justify-center p-3 border-b border-slate-100 ${
                        status === 'missing' ? 'bg-slate-100/70' : 'bg-white cursor-pointer'
                      }`}
                    >
                      {displayImg ? (
                        <img
                          src={displayImg}
                          alt={item.name}
                          loading="lazy"
                          className={`max-h-full max-w-full object-contain transition-all ${
                            status === 'missing' ? 'grayscale opacity-55' : ''
                          }`}
                        />
                      ) : (
                        <div className="text-center">
                          <div className="font-mono font-bold text-slate-400 text-sm">
                            #{item.set_number}
                          </div>
                          {item.release_year && (
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {item.release_year}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Year + Set # Pill */}
                      <span className="absolute top-2 left-2 bg-slate-900/80 text-white text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full">
                        #{item.set_number}
                      </span>

                      {/* Status Badge */}
                      {status === 'owned' && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                          <Check className="w-3 h-3" />
                          {t('seriesOwned', lang)}
                        </span>
                      )}
                      {status === 'wishlist' && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                          <Heart className="w-2.5 h-2.5 fill-white" />
                          {t('seriesInWishlist', lang)}
                        </span>
                      )}
                    </div>

                    {/* Details & Action */}
                    <div className="p-3 flex-1 flex flex-col gap-2">
                      <div>
                        <h4
                          className={`text-xs font-bold leading-snug line-clamp-2 ${
                            status === 'missing' ? 'text-slate-600' : 'text-slate-900'
                          }`}
                        >
                          {item.name}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {item.release_year ?? '—'}
                          {item.pieces ? ` · ${formatInt(item.pieces)} pcs` : ''}
                        </p>
                      </div>

                      <div className="mt-auto pt-1">
                        {status === 'owned' && ownedSet ? (
                          <button
                            type="button"
                            onClick={() => onEditOwned(ownedSet)}
                            className="w-full py-1.5 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold text-center transition-colors"
                          >
                            {labelCondition(ownedSet.condition, lang)} ·{' '}
                            {formatUSD(ownedSet.purchase_price)}
                          </button>
                        ) : status === 'wishlist' && wishSet ? (
                          <button
                            type="button"
                            onClick={() => onEditWishlist(wishSet)}
                            className="w-full py-1.5 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold text-center transition-colors"
                          >
                            {wishSet.market_price_used != null
                              ? `${lang === 'zh' ? '二手约' : 'Used'} ${formatUSD(
                                  wishSet.market_price_used
                                )}`
                              : wishSet.market_price_new != null
                              ? `${lang === 'zh' ? '未拆约' : 'New'} ${formatUSD(
                                  wishSet.market_price_new
                                )}`
                              : lang === 'zh'
                              ? '查看心愿单'
                              : 'View Wishlist'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isAddingThis}
                            onClick={() => void handleQuickAdd(item)}
                            className="w-full inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[11px] font-semibold transition-colors disabled:opacity-60"
                          >
                            {isAddingThis ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Heart className="w-3 h-3" />
                            )}
                            <span>
                              {isAddingThis
                                ? t('addingWishlist', lang)
                                : t('quickAddWishlist', lang)}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
