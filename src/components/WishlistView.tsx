import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ExternalLink,
  Grid2x2,
  Heart,
  Layers,
  LayoutGrid,
  List,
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
type WishlistViewMode = 'grid' | 'gallery' | 'table';
type WishlistSortCol = 'set' | 'theme' | 'year' | 'pieces' | 'msrp' | 'market_new' | 'market_used';
type SeriesStatusFilter = 'all' | 'owned' | 'wishlist' | 'missing';

const WISHLIST_VIEW_KEY = 'brickvault_wishlist_view_mode';

function getSavedWishlistView(): WishlistViewMode {
  const saved = localStorage.getItem(WISHLIST_VIEW_KEY);
  if (saved === 'grid' || saved === 'gallery' || saved === 'table') return saved;
  return 'grid';
}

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
  const [viewMode, setViewMode] = useState<WishlistViewMode>(() => getSavedWishlistView());
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [fetchingId, setFetchingId] = useState<string | null>(null);

  // Table sort state for Wishlist table view
  const [sortCol, setSortCol] = useState<WishlistSortCol>('year');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Series Checklist state
  const [activeSeriesId, setActiveSeriesId] = useState<SeriesId>('modular');
  const [seriesStatusFilter, setSeriesStatusFilter] = useState<SeriesStatusFilter>('all');
  const [catalogMap, setCatalogMap] = useState<Partial<Record<SeriesId, SeriesCatalogResponse>>>({});
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [addingSetNumber, setAddingSetNumber] = useState<string | null>(null);
  const loadedSeriesRef = useRef<Set<SeriesId>>(new Set());

  function changeViewMode(next: WishlistViewMode) {
    setViewMode(next);
    localStorage.setItem(WISHLIST_VIEW_KEY, next);
  }

  function toggleTableSort(col: WishlistSortCol) {
    if (sortCol === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'set' || col === 'theme' ? 'asc' : 'desc');
    }
  }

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
    const base = !q
      ? wishlistSets
      : wishlistSets.filter(
          (s) =>
            s.set_number.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.theme.toLowerCase().includes(q) ||
            s.notes.toLowerCase().includes(q)
        );

    const mult = sortDir === 'asc' ? 1 : -1;
    const numCmp = (x: number | null | undefined, y: number | null | undefined) => {
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x - y) * mult;
    };

    return [...base].sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case 'set':
          cmp = a.set_number.localeCompare(b.set_number, undefined, { numeric: true }) * mult;
          break;
        case 'theme':
          cmp = a.theme.localeCompare(b.theme) * mult;
          break;
        case 'year':
          cmp = numCmp(a.release_year, b.release_year);
          break;
        case 'pieces':
          cmp = numCmp(a.pieces, b.pieces);
          break;
        case 'msrp':
          cmp = numCmp(a.retail_price, b.retail_price);
          break;
        case 'market_new':
          cmp = numCmp(a.market_price_new ?? a.market_price, b.market_price_new ?? b.market_price);
          break;
        case 'market_used':
          cmp = numCmp(a.market_price_used, b.market_price_used);
          break;
      }
      if (cmp !== 0) return cmp;
      return a.set_number.localeCompare(b.set_number, undefined, { numeric: true });
    });
  }, [wishlistSets, search, sortCol, sortDir]);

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

  // Load active collector series cleanly (avoiding catalogMap in deps so loadingSeries always settles!)
  useEffect(() => {
    if (subTab !== 'series') return;
    if (loadedSeriesRef.current.has(activeSeriesId)) {
      setLoadingSeries(false);
      return;
    }
    let cancelled = false;
    setLoadingSeries(true);
    fetchSeriesCatalog(activeSeriesId)
      .then((res) => {
        loadedSeriesRef.current.add(activeSeriesId);
        if (!cancelled) {
          setCatalogMap((prev) => ({ ...prev, [activeSeriesId]: res }));
          setLoadingSeries(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingSeries(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, activeSeriesId]);

  async function handleForceRefreshSeries() {
    if (loadingSeries) return;
    setLoadingSeries(true);
    try {
      const res = await fetchSeriesCatalog(activeSeriesId, true);
      loadedSeriesRef.current.add(activeSeriesId);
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
      // Non-blocking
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
    for (const r of seriesRows) {
      if (r.status === 'owned') owned++;
      else if (r.status === 'wishlist') wishlist++;
    }
    const total = seriesRows.length;
    // Wishlist sets are also unowned, so Missing = total - owned (always satisfies Owned + Missing = Total)
    const missing = total - owned;
    const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
    return { total, owned, wishlist, missing, pct };
  }, [seriesRows]);

  const visibleSeriesRows = useMemo(() => {
    if (seriesStatusFilter === 'all') return seriesRows;
    if (seriesStatusFilter === 'missing') return seriesRows.filter((r) => r.status !== 'owned');
    return seriesRows.filter((r) => r.status === seriesStatusFilter);
  }, [seriesRows, seriesStatusFilter]);

  function SortHeader({
    col,
    label,
    align = 'left',
  }: {
    col: WishlistSortCol;
    label: string;
    align?: 'left' | 'right' | 'center';
  }) {
    const active = sortCol === col;
    return (
      <button
        type="button"
        onClick={() => toggleTableSort(col)}
        className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[11px] hover:text-slate-900 transition-colors cursor-pointer ${
          active ? 'text-rose-600' : 'text-slate-500'
        } ${align === 'right' ? 'justify-end ml-auto' : align === 'center' ? 'justify-center' : ''}`}
      >
        <span>{label}</span>
        {active ? (
          sortDir === 'asc' ? (
            <ArrowUp className="w-3 h-3" />
          ) : (
            <ArrowDown className="w-3 h-3" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-35" />
        )}
      </button>
    );
  }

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

          {/* Search, Batch Refresh & 3-Way View Switcher Toolbar */}
          {wishlistSets.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-xs flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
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

              {/* 3-Way View Switcher (matching Collection!) */}
              <div className="flex items-center bg-slate-100 p-1 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => changeViewMode('grid')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'grid' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                  }`}
                  title={lang === 'zh' ? '详细卡片视图' : 'Detailed Card View'}
                  aria-label="Detailed Card View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => changeViewMode('gallery')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'gallery' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                  }`}
                  title={lang === 'zh' ? '图鉴墙视图' : 'Photo Gallery Wall'}
                  aria-label="Photo Gallery Wall"
                >
                  <Grid2x2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => changeViewMode('table')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'table' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                  }`}
                  title={lang === 'zh' ? '紧凑列表 / 表格视图' : 'Compact List / Table View'}
                  aria-label="Compact List / Table View"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Wishlist Content: Empty / Card Grid / Gallery Wall / Compact List & Table */}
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
          ) : viewMode === 'gallery' ? (
            /* ==================== WISHLIST GALLERY WALL VIEW ==================== */
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3">
              {filteredWishlist.map((set) => (
                <div
                  key={set.id}
                  onClick={() => onEditWishlist(set)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onEditWishlist(set);
                  }}
                  className="group bg-white rounded-2xl border border-rose-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col cursor-pointer"
                >
                  <div className="relative h-36 sm:h-40 bg-slate-50 flex items-center justify-center p-2.5 border-b border-slate-100 overflow-hidden shrink-0">
                    {set.image_url ? (
                      <img
                        src={set.image_url}
                        alt={set.name}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain group-hover:scale-[1.03] transition-transform"
                      />
                    ) : (
                      <div className="font-mono font-bold text-rose-700 text-xs bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-lg">
                        #{set.set_number}
                      </div>
                    )}
                    <span className="absolute top-1.5 left-1.5 bg-slate-900/80 text-white text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full">
                      #{set.set_number}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleWatch(set);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/90 shadow-xs"
                      title={t('watchLabel', lang)}
                    >
                      <Star
                        className={`w-3 h-3 ${
                          set.is_watched ? 'text-amber-500 fill-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="p-2.5 flex-1 flex flex-col gap-1.5">
                    <h3 className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                      {set.name}
                    </h3>
                    <p className="text-[10px] text-slate-400 truncate">
                      {set.release_year ? `${set.release_year} · ` : ''}
                      {set.pieces ? `${formatInt(set.pieces)} pcs` : set.theme}
                    </p>
                    <div className="mt-auto pt-1 flex items-center justify-between text-[11px] gap-1">
                      <span className="text-slate-500">
                        {lang === 'zh' ? '二手' : 'Used'}{' '}
                        <strong className="text-emerald-700">
                          {set.market_price_used != null ? formatUSD(set.market_price_used) : '—'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkAsPurchased(set);
                        }}
                        className="p-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                        title={t('markAsPurchased', lang)}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : viewMode === 'table' ? (
            /* ==================== WISHLIST COMPACT LIST & TABLE VIEW ==================== */
            <>
              {/* Mobile Compact List */}
              <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {filteredWishlist.map((set) => (
                  <div
                    key={set.id}
                    onClick={() => onEditWishlist(set)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onEditWishlist(set);
                    }}
                    className="flex items-center gap-3 p-3 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-slate-200/60">
                      {set.image_url ? (
                        <img
                          src={set.image_url}
                          alt={set.name}
                          loading="lazy"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <span className="font-mono text-[10px] font-bold text-rose-600">
                          {set.set_number}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          #{set.set_number}
                        </span>
                        {set.release_year && (
                          <span className="text-[10px] text-slate-400">{set.release_year}</span>
                        )}
                        {set.is_watched && (
                          <Star className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                        {set.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {set.theme}
                        {set.pieces ? ` · ${formatInt(set.pieces)} pcs` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-xs font-bold text-emerald-700">
                        {set.market_price_used != null
                          ? `${lang === 'zh' ? '二手 ' : 'U '}${formatUSD(set.market_price_used)}`
                          : set.market_price_new != null
                          ? `${lang === 'zh' ? '新 ' : 'N '}${formatUSD(set.market_price_new)}`
                          : '—'}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkAsPurchased(set);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-semibold"
                      >
                        <ShoppingBag className="w-2.5 h-2.5" />
                        <span>{lang === 'zh' ? '已买到' : 'Got It'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Sortable Data Table */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="py-3 px-4">
                          <SortHeader col="set" label={lang === 'zh' ? '套装' : 'Set'} />
                        </th>
                        <th className="py-3 px-3">
                          <SortHeader col="theme" label={lang === 'zh' ? '系列' : 'Theme'} />
                        </th>
                        <th className="py-3 px-2.5 text-center">
                          <SortHeader
                            col="year"
                            label={lang === 'zh' ? '年份' : 'Year'}
                            align="center"
                          />
                        </th>
                        <th className="py-3 px-2.5 text-right">
                          <SortHeader
                            col="pieces"
                            label={lang === 'zh' ? '零件数' : 'Pieces'}
                            align="right"
                          />
                        </th>
                        <th className="py-3 px-2.5 text-right">
                          <SortHeader col="msrp" label="MSRP" align="right" />
                        </th>
                        <th className="py-3 px-2.5 text-right">
                          <SortHeader
                            col="market_new"
                            label={lang === 'zh' ? '未拆市价' : 'New Market'}
                            align="right"
                          />
                        </th>
                        <th className="py-3 px-2.5 text-right">
                          <SortHeader
                            col="market_used"
                            label={lang === 'zh' ? '二手市价' : 'Built / Used'}
                            align="right"
                          />
                        </th>
                        <th className="py-3 px-4 text-right uppercase tracking-wider text-[11px] font-semibold">
                          {lang === 'zh' ? '操作' : 'Actions'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredWishlist.map((set) => {
                        const links = getMarketPriceLinks(set.set_number, set.name);
                        const bricklink = links[0];
                        const brickeconomy = links[1];
                        return (
                          <tr key={set.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4">
                              <div
                                onClick={() => onEditWishlist(set)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') onEditWishlist(set);
                                }}
                                className="flex items-center gap-3 cursor-pointer group"
                              >
                                <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                                  {set.image_url ? (
                                    <img
                                      src={set.image_url}
                                      alt={set.name}
                                      className="w-full h-full object-contain p-0.5 group-hover:scale-105 transition-transform"
                                    />
                                  ) : (
                                    <span className="font-mono text-[10px] font-bold text-rose-600">
                                      {set.set_number}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 group-hover:text-rose-600 transition-colors truncate max-w-[220px]">
                                    {set.name}
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-500">
                                    #{set.set_number}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {set.theme}
                            </td>
                            <td className="py-3 px-2.5 text-center font-mono text-slate-600">
                              {set.release_year ?? '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono text-slate-600">
                              {formatInt(set.pieces)}
                            </td>
                            <td className="py-3 px-2.5 text-right text-slate-500 whitespace-nowrap">
                              {set.retail_price != null ? formatUSD(set.retail_price) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                              {formatUSD(set.market_price_new ?? set.market_price)}
                            </td>
                            <td className="py-3 px-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                              {formatUSD(set.market_price_used)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onMarkAsPurchased(set)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                                  title={t('markAsPurchased', lang)}
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  <span>{lang === 'zh' ? '已买到' : 'Got It'}</span>
                                </button>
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
                                    className={`w-3.5 h-3.5 ${
                                      set.is_watched ? 'fill-amber-400' : ''
                                    }`}
                                  />
                                </button>
                                <a
                                  href={bricklink.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-medium"
                                >
                                  BL <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                                <a
                                  href={brickeconomy.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-medium"
                                >
                                  BE <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => onEditWishlist(set)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteId === set.id ? (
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
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(set.id)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            /* ==================== WISHLIST DETAILED CARD GRID VIEW ==================== */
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
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-semibold text-slate-800">
                  {lang === 'zh'
                    ? `已收集 ${seriesCounts.owned} / ${seriesCounts.total} 盒 (${seriesCounts.pct}%)`
                    : `${seriesCounts.owned} of ${seriesCounts.total} Collected (${seriesCounts.pct}%)`}
                </span>
                <span className="text-slate-500">
                  {seriesCounts.missing === 0
                    ? lang === 'zh'
                      ? '已全部集齐 🎉'
                      : 'Complete Set 🎉'
                    : lang === 'zh'
                    ? `缺 ${seriesCounts.missing} 盒${
                        seriesCounts.wishlist > 0 ? `（含 ${seriesCounts.wishlist} 盒心愿单）` : ''
                      }`
                    : `${seriesCounts.missing} Missing${
                        seriesCounts.wishlist > 0 ? ` (${seriesCounts.wishlist} on Wishlist)` : ''
                      }`}
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${(seriesCounts.owned / Math.max(1, seriesCounts.total)) * 100}%` }}
                />
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `${t('allQuick', lang)} (${seriesCounts.total})` },
                  { id: 'owned', label: `✓ ${t('seriesOwned', lang)} (${seriesCounts.owned})` },
                  { id: 'missing', label: `${t('seriesMissing', lang)} (${seriesCounts.missing})` },
                  ...(seriesCounts.wishlist > 0
                    ? [
                        {
                          id: 'wishlist' as const,
                          label: `♥ ${t('seriesInWishlist', lang)} (${seriesCounts.wishlist})`,
                        },
                      ]
                    : []),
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
