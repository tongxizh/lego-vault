import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Cloud,
  Database,
  Gift,
  Grid2x2,
  Heart,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CONDITIONS,
  getEffectiveMarketPrice,
  isFragmentedChinaStore,
  isFreeCategory,
  type LegoCategory,
  type LegoCondition,
  type LegoSet,
  type LegoSetInput,
  type SortField,
} from './types';
import {
  bulkInsertSets,
  clearAllLocalSets,
  importSetsFromJson,
  isUsingDemoData,
  loadSets,
  removeSet,
  restoreDemoLocalSets,
  saveSet,
} from './lib/storage';
import { supabase } from './lib/supabase';
import { lookupSetOnRebrickable } from './lib/rebrickable';
import { fetchLiveMarketPrice } from './lib/marketPrice';
import { calcRoi } from './lib/format';
import {
  getSavedLang,
  labelCategory,
  labelCondition,
  labelStore,
  saveLang,
  t,
  type Lang,
} from './lib/i18n';
import { DashboardStats } from './components/DashboardStats';
import { SetCard } from './components/SetCard';
import { SetGallery } from './components/SetGallery';
import { SetTable } from './components/SetTable';
import { SetFormModal } from './components/SetFormModal';
import { SettingsModal } from './components/SettingsModal';
import { BatchImportModal } from './components/BatchImportModal';
import { WishlistView } from './components/WishlistView';
import { WishlistModal } from './components/WishlistModal';
import type { SeriesCatalogItem } from './lib/seriesCatalog';

const AnalyticsDashboard = lazy(() => import('./components/AnalyticsDashboard'));

type ActiveTab = 'collection' | 'wishlist' | 'analytics';
type ViewMode = 'grid' | 'gallery' | 'table';
type QuickPill = 'ALL' | 'WATCHED' | 'FREE_GWP' | LegoCondition;

const VIEW_MODE_KEY = 'brickvault_view_mode';

function getSavedViewMode(): ViewMode {
  const v = localStorage.getItem(VIEW_MODE_KEY);
  if (v === 'grid' || v === 'gallery' || v === 'table') return v;
  return 'grid';
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => getSavedLang());
  const [sets, setSets] = useState<LegoSet[]>([]);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demoBanner, setDemoBanner] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('collection');
  const [viewMode, setViewMode] = useState<ViewMode>(() => getSavedViewMode());

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    localStorage.setItem(VIEW_MODE_KEY, next);
  }

  // Search & filters
  const [search, setSearch] = useState('');
  const [quickPill, setQuickPill] = useState<QuickPill>('ALL');
  const [conditionFilter, setConditionFilter] = useState<LegoCondition | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<LegoCategory | 'ALL'>('ALL');
  const [storeFilter, setStoreFilter] = useState<string>('ALL');
  const [themeFilter, setThemeFilter] = useState<string>('ALL');
  const [hideArchived, setHideArchived] = useState(false);
  const [includeWishlistInCollection, setIncludeWishlistInCollection] = useState(false);
  const [sortBy, setSortBy] = useState<SortField>('purchase_date_desc');
  const [showFilters, setShowFilters] = useState(false);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<LegoSet | null>(null);
  const [promotingFromWishlist, setPromotingFromWishlist] = useState(false);
  const [wishlistModalOpen, setWishlistModalOpen] = useState(false);
  const [editingWishlistSet, setEditingWishlistSet] = useState<LegoSet | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // One-click batch backfill for sets missing box art / pieces
  const [backfilling, setBackfilling] = useState(false);
  const [backfillProgress, setBackfillProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [backfillMsg, setBackfillMsg] = useState<string | null>(null);
  const [dismissedMissingBanner, setDismissedMissingBanner] = useState(false);

  // Batch refresh for starred (Watched) sets
  const [refreshingWatched, setRefreshingWatched] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  function toggleLang() {
    const next: Lang = lang === 'en' ? 'zh' : 'en';
    setLang(next);
    saveLang(next);
  }

  async function refreshData(silent = false) {
    if (!silent) setLoading(true);
    setError(null);
    try {
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        setUserEmail(data.user?.email ?? null);
      } else {
        setUserEmail(null);
      }
      const res = await loadSets();
      setSets(res.sets);
      setStorageMode(res.mode);
      setDemoBanner(res.mode === 'local' && isUsingDemoData());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load collection.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void refreshData();
  }, []);

  // Lock background page scroll on iPhone/desktop whenever any modal is open
  useEffect(() => {
    const anyModalOpen = formOpen || wishlistModalOpen || importOpen || settingsOpen;
    if (anyModalOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [formOpen, wishlistModalOpen, importOpen, settingsOpen]);

  const collectionSets = useMemo(
    () => sets.filter((s) => s.condition !== 'Wishlist'),
    [sets]
  );

  const wishlistCount = useMemo(
    () => sets.filter((s) => s.condition === 'Wishlist').length,
    [sets]
  );

  const uniqueStores = useMemo(
    () => Array.from(new Set(collectionSets.map((s) => s.store).filter(Boolean))).sort(),
    [collectionSets]
  );

  const uniqueThemes = useMemo(
    () => Array.from(new Set(sets.map((s) => s.theme).filter(Boolean))).sort(),
    [sets]
  );

  const missingMetaSets = useMemo(
    () => sets.filter((s) => !s.image_url || s.pieces == null),
    [sets]
  );

  // Live counts for 1-tap Quick Filter Pills (strictly scoped to Collection, excluding Wishlist)
  const quickCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: collectionSets.length, WATCHED: 0, FREE_GWP: 0 };
    for (const c of CONDITIONS) counts[c] = 0;
    for (const s of collectionSets) {
      counts[s.condition] = (counts[s.condition] ?? 0) + 1;
      if (s.is_watched) counts.WATCHED++;
      if (isFreeCategory(s.category) || s.purchase_price === 0) {
        counts.FREE_GWP++;
      }
    }
    return counts;
  }, [collectionSets]);

  function selectQuickPill(pill: QuickPill) {
    setQuickPill(pill);
    if (pill === 'ALL' || pill === 'WATCHED' || pill === 'FREE_GWP') {
      setConditionFilter('ALL');
      setCategoryFilter('ALL');
    } else {
      setConditionFilter(pill);
      setCategoryFilter('ALL');
    }
  }

  const filteredSets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sets.filter((s) => {
      // Strictly separate Wishlist from Collection unless user explicitly toggles Include Wishlist
      if (s.condition === 'Wishlist' && !includeWishlistInCollection && conditionFilter !== 'Wishlist') {
        return false;
      }
      if (quickPill === 'WATCHED' && !s.is_watched) return false;
      if (quickPill === 'FREE_GWP' && !isFreeCategory(s.category) && s.purchase_price > 0) {
        return false;
      }
      if (conditionFilter !== 'ALL' && s.condition !== conditionFilter) return false;
      if (categoryFilter !== 'ALL' && (s.category || 'Purchase') !== categoryFilter) return false;
      if (
        hideArchived &&
        conditionFilter === 'ALL' &&
        (s.condition === 'Sold' || s.condition === 'Gifted / Lost')
      ) {
        return false;
      }
      if (storeFilter !== 'ALL' && s.store !== storeFilter) return false;
      if (themeFilter !== 'ALL' && s.theme !== themeFilter) return false;
      if (!q) return true;
      return (
        s.set_number.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.theme.toLowerCase().includes(q) ||
        (s.category || 'Purchase').toLowerCase().includes(q) ||
        s.store.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'purchase_date_desc': {
          const dA = a.purchase_date || '';
          const dB = b.purchase_date || '';
          if (!dA && !dB) return b.created_at.localeCompare(a.created_at);
          if (!dA) return 1;
          if (!dB) return -1;
          return dB.localeCompare(dA);
        }
        case 'purchase_date_asc': {
          const dA = a.purchase_date || '';
          const dB = b.purchase_date || '';
          if (!dA && !dB) return a.created_at.localeCompare(b.created_at);
          if (!dA) return 1;
          if (!dB) return -1;
          return dA.localeCompare(dB);
        }
        case 'purchase_price_desc':
          return b.purchase_price * b.quantity - a.purchase_price * a.quantity;
        case 'market_price_desc':
          return (
            (getEffectiveMarketPrice(b).price ?? b.purchase_price) * b.quantity -
            (getEffectiveMarketPrice(a).price ?? a.purchase_price) * a.quantity
          );
        case 'roi_desc': {
          const rA = calcRoi(a);
          const rB = calcRoi(b);
          const roiA = rA ? (rA.pct ?? (rA.isFree ? 9999 : -9999)) : -9999;
          const roiB = rB ? (rB.pct ?? (rB.isFree ? 9999 : -9999)) : -9999;
          return roiB - roiA;
        }
        case 'pieces_desc':
          return (b.pieces ?? 0) - (a.pieces ?? 0);
        case 'set_number_asc':
          return a.set_number.localeCompare(b.set_number, undefined, { numeric: true });
        default:
          return 0;
      }
    });
  }, [
    sets,
    search,
    quickPill,
    conditionFilter,
    categoryFilter,
    hideArchived,
    includeWishlistInCollection,
    storeFilter,
    themeFilter,
    sortBy,
  ]);

  async function handleSaveSet(input: LegoSetInput) {
    await saveSet(input);
    await refreshData(true);
  }

  async function handleSaveMany(inputs: LegoSetInput[]) {
    await bulkInsertSets(inputs);
    await refreshData(true);
  }

  async function handleSplitOneCopy(original: LegoSet, newCondition: LegoCondition) {
    if (original.quantity < 2) return;
    const { id: _ignoredId, created_at: _c, updated_at: _u, ...base } = original;
    const prefersNew = newCondition === 'Sealed (MISB)' || newCondition === 'Wishlist';
    const nextEffMarket = prefersNew
      ? original.market_price_new ?? original.market_price_used ?? original.market_price
      : original.market_price_used ?? original.market_price_new ?? original.market_price;

    await saveSet({
      ...original,
      quantity: original.quantity - 1,
    });
    await saveSet({
      ...base,
      quantity: 1,
      condition: newCondition,
      market_price: nextEffMarket,
    });
    await refreshData(true);
    setRefreshMsg(
      lang === 'zh'
        ? `已将 #${original.set_number} 拆出 1 盒为「${labelCondition(newCondition, lang)}」（原记录剩余 ×${
            original.quantity - 1
          }）`
        : `Split 1 copy of #${original.set_number} as ${newCondition} (${
            original.quantity - 1
          } remaining).`
    );
  }

  async function handleDeleteSet(id: string) {
    setSets((prev) => prev.filter((s) => s.id !== id));
    try {
      await removeSet(id);
      await refreshData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete set.');
      await refreshData(true);
    }
  }

  async function handleQuickPriceUpdate(set: LegoSet, newMarketPrice: number) {
    const today = new Date().toISOString().slice(0, 10);
    const prefersNew = set.condition === 'Sealed (MISB)' || set.condition === 'Wishlist';
    const patch = {
      market_price: newMarketPrice,
      market_price_new: prefersNew ? newMarketPrice : set.market_price_new,
      market_price_used: !prefersNew ? newMarketPrice : set.market_price_used,
      market_price_updated_at: today,
      price_source: 'Manual',
    };
    setSets((prev) => prev.map((s) => (s.id === set.id ? { ...s, ...patch } : s)));
    try {
      await saveSet({ ...set, ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update price.');
      await refreshData(true);
    }
  }

  async function handleToggleWatch(set: LegoSet) {
    const nextWatched = !set.is_watched;
    // Optimistic instant UI toggle: zero reload, zero scroll jump!
    setSets((prev) => prev.map((s) => (s.id === set.id ? { ...s, is_watched: nextWatched } : s)));
    setError(null);
    try {
      await saveSet({
        ...set,
        is_watched: nextWatched,
      });
    } catch (err) {
      // Revert if database write failed (e.g., migration_005 not run yet)
      setSets((prev) => prev.map((s) => (s.id === set.id ? { ...s, is_watched: set.is_watched } : s)));
      setError(
        err instanceof Error
          ? `Failed to save star: ${err.message}`
          : 'Failed to update watched status.'
      );
    }
  }

  async function handleRefreshPricesBatch(targetSets: LegoSet[], labelEn: string, labelZh: string) {
    if (targetSets.length === 0 || refreshingWatched) return;

    setRefreshingWatched(true);
    setRefreshMsg(null);

    // Deduplicate API lookups by set_number
    const uniqueNums = Array.from(new Set(targetSets.map((s) => s.set_number.trim())));
    setRefreshProgress({ done: 0, total: uniqueNums.length });

    const today = new Date().toISOString().slice(0, 10);
    const cache = new Map<
      string,
      { newPrice: number | null; usedPrice: number | null; msrp: number | null; source: string }
    >();
    let firstError: string | null = null;

    for (let i = 0; i < uniqueNums.length; i++) {
      const num = uniqueNums[i];
      try {
        const res = await fetchLiveMarketPrice(num);
        cache.set(num, {
          newPrice: res.market_price_new,
          usedPrice: res.market_price_used,
          msrp: res.retail_price_usd,
          source: res.price_source || 'BrickVault + BrickOwl',
        });
      } catch (err) {
        if (!firstError && err instanceof Error) firstError = err.message;
      }
      setRefreshProgress({ done: i + 1, total: uniqueNums.length });
      if (i < uniqueNums.length - 1) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }

    let updatedRows = 0;
    for (const s of targetSets) {
      const hit = cache.get(s.set_number.trim());
      if (!hit) continue;
      const nextNew = hit.newPrice ?? s.market_price_new;
      const nextUsed = hit.usedPrice ?? s.market_price_used;
      const prefersNew = s.condition === 'Sealed (MISB)' || s.condition === 'Wishlist';
      const nextEffective = prefersNew ? nextNew ?? nextUsed : nextUsed ?? nextNew;
      await saveSet({
        ...s,
        retail_price: s.retail_price ?? hit.msrp,
        market_price_new: nextNew,
        market_price_used: nextUsed,
        market_price: nextEffective,
        market_price_updated_at: today,
        price_source: hit.source,
      });
      updatedRows++;
    }

    setRefreshingWatched(false);
    setRefreshProgress(null);
    await refreshData(true);

    if (updatedRows === 0 && firstError) {
      setRefreshMsg(firstError);
    } else {
      setRefreshMsg(
        lang === 'zh'
          ? `已刷新 ${updatedRows} / ${targetSets.length} 套${labelZh}的最新市价（BrickVault + BrickOwl）！`
          : `Refreshed live market prices for ${updatedRows} of ${targetSets.length} ${labelEn} set(s)!`
      );
    }
  }

  async function handleRefreshWatchedPrices() {
    const watchedSets = collectionSets.filter((s) => s.is_watched);
    await handleRefreshPricesBatch(watchedSets, 'watched', '关注乐高');
  }

  async function handleRefreshWishlistPrices() {
    const wishlistSets = sets.filter((s) => s.condition === 'Wishlist');
    await handleRefreshPricesBatch(wishlistSets, 'wishlist', '心愿单乐高');
  }

  async function handleQuickAddToWishlist(item: SeriesCatalogItem) {
    const today = new Date().toISOString().slice(0, 10);
    let imageUrl = item.image_url;
    let pieces = item.pieces;
    let releaseYear = item.release_year;
    let name = item.name;
    let retailPrice: number | null = null;
    let marketNew: number | null = null;
    let marketUsed: number | null = null;
    let priceSource = '';

    // Enrich missing box art/MSRP and live New/Used market prices in parallel
    const [rbRes, mpRes] = await Promise.allSettled([
      !imageUrl ? lookupSetOnRebrickable(item.set_number) : Promise.resolve(null),
      fetchLiveMarketPrice(item.set_number),
    ]);

    if (rbRes.status === 'fulfilled' && rbRes.value) {
      imageUrl = rbRes.value.image_url || imageUrl;
      pieces = rbRes.value.pieces ?? pieces;
      releaseYear = rbRes.value.release_year ?? releaseYear;
      name = rbRes.value.name || name;
      retailPrice = rbRes.value.retail_price_usd ?? retailPrice;
    }

    if (mpRes.status === 'fulfilled' && mpRes.value) {
      marketNew = mpRes.value.market_price_new;
      marketUsed = mpRes.value.market_price_used;
      retailPrice = retailPrice ?? mpRes.value.retail_price_usd;
      priceSource = mpRes.value.price_source || 'BrickVault + BrickOwl';
    }

    const effMarket = marketNew ?? marketUsed;

    await saveSet({
      set_number: item.set_number,
      name,
      theme: item.theme,
      category: 'Purchase',
      release_year: releaseYear,
      pieces,
      image_url: imageUrl,
      purchase_date: null,
      purchase_price: 0,
      retail_price: retailPrice,
      market_price: effMarket,
      market_price_new: marketNew,
      market_price_used: marketUsed,
      market_price_updated_at: effMarket != null ? today : null,
      price_source: effMarket != null ? priceSource : '',
      is_watched: true,
      sold_price: null,
      sold_date: null,
      store: 'Wishlist',
      quantity: 1,
      condition: 'Wishlist',
      location: '',
      notes: '',
    });

    await refreshData(true);
    setRefreshMsg(
      lang === 'zh'
        ? `已将 #${item.set_number} ${name} 加入心愿单${
            effMarket != null ? '并同步最新市价' : ''
          }！`
        : `Added #${item.set_number} ${name} to Wishlist${
            effMarket != null ? ' with live market pricing' : ''
          }!`
    );
  }

  async function handleBatchImport(rows: LegoSetInput[]) {
    await bulkInsertSets(rows);
    await refreshData(true);
  }

  async function handleNormalizeChinaStores() {
    const targets = sets.filter((s) => isFragmentedChinaStore(s.store));
    if (targets.length === 0) return;

    // Optimistic UI update
    const targetIds = new Set(targets.map((s) => s.id));
    setSets((prev) =>
      prev.map((s) => (targetIds.has(s.id) ? { ...s, store: 'China Online Stores' } : s))
    );

    try {
      for (const s of targets) {
        await saveSet({
          ...s,
          store: 'China Online Stores',
        });
      }
      await refreshData(true);
      setRefreshMsg(
        lang === 'zh'
          ? `已将 ${targets.length} 条记录的购买渠道统一合并为「国内网购 / 带回 (China Online Stores)」！`
          : `Unified ${targets.length} record(s) into "China Online Stores"!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unify store names.');
      await refreshData(true);
    }
  }

  async function handleAutoFillMissing() {
    if (missingMetaSets.length === 0 || backfilling) return;
    setBackfilling(true);
    setBackfillMsg(null);
    setBackfillProgress({ done: 0, total: missingMetaSets.length });

    let filled = 0;
    let missingKey = false;

    for (let i = 0; i < missingMetaSets.length; i++) {
      const s = missingMetaSets[i];
      try {
        const info = await lookupSetOnRebrickable(s.set_number);
        const autoGwp =
          s.purchase_price === 0 &&
          s.category === 'Purchase' &&
          info.theme.toLowerCase().includes('promotional');
        await saveSet({
          ...s,
          name: s.name.startsWith('LEGO Set #') && info.name ? info.name : s.name,
          theme: s.theme === 'Other' && info.theme ? info.theme : s.theme,
          category: autoGwp ? 'GWP' : s.category,
          release_year: s.release_year ?? info.release_year,
          pieces: s.pieces ?? info.pieces,
          image_url: s.image_url || info.image_url,
          retail_price: s.retail_price ?? info.retail_price_usd ?? null,
        });
        filled++;
      } catch (err) {
        if (err instanceof Error && err.message === 'NO_API_KEY') {
          missingKey = true;
          break;
        }
      }
      setBackfillProgress({ done: i + 1, total: missingMetaSets.length });
      if (i < missingMetaSets.length - 1) {
        await new Promise((res) => setTimeout(res, 180));
      }
    }

    setBackfilling(false);
    setBackfillProgress(null);
    await refreshData(true);

    if (missingKey) {
      setBackfillMsg(
        'No Rebrickable API Key found. Add REBRICKABLE_API_KEY in Vercel (permanent) or Settings.'
      );
      setSettingsOpen(true);
    } else {
      setBackfillMsg(
        lang === 'zh'
          ? `已成功自动补全 ${filled} / ${missingMetaSets.length} 套乐高的盒图与参数！`
          : `Auto-Filled ${filled} of ${missingMetaSets.length} set(s) with box art & details!`
      );
    }
  }

  function openAddModal() {
    setEditingSet(null);
    setPromotingFromWishlist(false);
    setFormOpen(true);
  }

  function openEditModal(set: LegoSet) {
    if (set.condition === 'Wishlist') {
      setEditingWishlistSet(set);
      setWishlistModalOpen(true);
      return;
    }
    setEditingSet(set);
    setPromotingFromWishlist(false);
    setFormOpen(true);
  }

  function openAddWishlistModal() {
    setEditingWishlistSet(null);
    setWishlistModalOpen(true);
  }

  function openEditWishlistModal(set: LegoSet) {
    setEditingWishlistSet(set);
    setWishlistModalOpen(true);
  }

  function openPromoteWishlistToOwned(set: LegoSet) {
    setEditingSet(set);
    setPromotingFromWishlist(true);
    setFormOpen(true);
  }

  function resetAllFilters() {
    setSearch('');
    setQuickPill('ALL');
    setConditionFilter('ALL');
    setCategoryFilter('ALL');
    setStoreFilter('ALL');
    setThemeFilter('ALL');
    setHideArchived(false);
    setIncludeWishlistInCollection(false);
  }

  const activeDropdownCount =
    (storeFilter !== 'ALL' ? 1 : 0) +
    (themeFilter !== 'ALL' ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (includeWishlistInCollection ? 1 : 0);

  const visibleQuickConditions: LegoCondition[] = [
    'Sealed (MISB)',
    'Built',
    'In Progress',
    'Disassembled',
    'Sold',
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28 sm:pb-12">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 pt-safe">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="BrickVault" className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-xs" />
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 leading-none">
                BrickVault
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                {t('subtitle', lang)}
              </p>
            </div>
          </div>

          {/* Desktop Tab Switcher */}
          <nav className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('collection')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'collection'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {t('collection', lang)} ({collectionSets.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wishlist')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'wishlist'
                  ? 'bg-white text-rose-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${activeTab === 'wishlist' ? 'fill-rose-500' : ''}`} />
              {t('wishlistTab', lang)} ({wishlistCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {t('analytics', lang)}
            </button>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* 1-Click Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
              title="Switch Language / 切换中英文"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === 'en' ? '中文' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600"
              title="Storage & Settings"
            >
              {storageMode === 'supabase' ? (
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Database className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span className="hidden md:inline">
                {storageMode === 'supabase' ? t('cloud', lang) : t('local', lang)}
              </span>
              <Settings className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Clear labeled Import button (visible on both mobile & desktop!) */}
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
              title="Batch import from LEGO.com PDF, Quick List, or CSV"
            >
              <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>{t('importBtn', lang)}</span>
            </button>

            {/* Desktop Primary CTA (context-aware: Add Set vs Add to Wishlist) */}
            <button
              type="button"
              onClick={activeTab === 'wishlist' ? openAddWishlistModal : openAddModal}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-sm font-semibold shadow-xs transition-colors ${
                activeTab === 'wishlist'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#D01012] hover:bg-[#b50e10]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{activeTab === 'wishlist' ? t('addWishlist', lang) : t('addSet', lang)}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 space-y-4 sm:space-y-5">
        {/* Sample Data Notice */}
        {demoBanner && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              <strong>{t('sampleLoaded', lang)}</strong> {t('sampleDesc', lang)}
            </span>
            <button
              type="button"
              onClick={async () => {
                await clearAllLocalSets();
                await refreshData();
              }}
              className="px-3 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 shrink-0"
            >
              {t('clearSamples', lang)}
            </button>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs">
            {error}
          </div>
        )}

        {/* One-Click Auto-Fill Missing Box Art / Pieces Banner */}
        {!demoBanner && !loading && !dismissedMissingBanner && missingMetaSets.length > 0 && (
          <div className="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
            <div className="flex flex-wrap items-center gap-1.5">
              <span>
                <strong>{missingMetaSets.length}</strong> {t('missingMetaSuffix', lang)}
              </span>
              {missingMetaSets.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openEditModal(s)}
                  className="px-2 py-0.5 rounded-full bg-white border border-sky-300 text-sky-900 font-mono text-[11px] font-semibold hover:bg-sky-100 transition-colors"
                  title={`Click to edit #${s.set_number} (${s.name})`}
                >
                  #{s.set_number}
                </button>
              ))}
              {missingMetaSets.length > 6 && (
                <span className="text-sky-700 font-medium">+{missingMetaSets.length - 6}</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={backfilling}
                onClick={handleAutoFillMissing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60"
              >
                {backfilling ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD500]" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#FFD500]" />
                )}
                <span>
                  {backfilling && backfillProgress
                    ? `${t('autoFilling', lang)} ${backfillProgress.done}/${backfillProgress.total}...`
                    : t('autoFillMissing', lang)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedMissingBanner(true)}
                className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-100"
                title={t('dismiss', lang)}
                aria-label="Dismiss missing info notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {backfillMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span>{backfillMsg}</span>
            <button
              type="button"
              onClick={() => setBackfillMsg(null)}
              className="text-emerald-700 hover:underline font-semibold"
            >
              {t('dismiss', lang)}
            </button>
          </div>
        )}

        {refreshMsg && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span>{refreshMsg}</span>
            <button
              type="button"
              onClick={() => setRefreshMsg(null)}
              className="text-amber-800 hover:underline font-semibold shrink-0"
            >
              {t('dismiss', lang)}
            </button>
          </div>
        )}

        {activeTab === 'analytics' ? (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#D01012]" />
                <span>{lang === 'zh' ? '正在加载交互式数据看板...' : 'Loading interactive charts...'}</span>
              </div>
            }
          >
            <AnalyticsDashboard
              sets={sets}
              lang={lang}
              onNormalizeChinaStores={handleNormalizeChinaStores}
            />
          </Suspense>
        ) : activeTab === 'wishlist' ? (
          <WishlistView
            sets={sets}
            lang={lang}
            onAddWishlist={openAddWishlistModal}
            onEditWishlist={openEditWishlistModal}
            onEditOwned={openEditModal}
            onQuickAddToWishlist={handleQuickAddToWishlist}
            onMarkAsPurchased={openPromoteWishlistToOwned}
            onDelete={handleDeleteSet}
            onToggleWatch={handleToggleWatch}
            onRefreshWishlistPrices={handleRefreshWishlistPrices}
            refreshingWishlist={refreshingWatched}
            refreshWishlistProgress={refreshProgress}
            onUpdateWishlistSet={handleSaveSet}
          />
        ) : (
          <>
            {/* Compact KPI Overview */}
            <DashboardStats sets={sets} lang={lang} />

            {/* Search, 1-Tap Quick Filter Pills, & Sort Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 sm:p-3.5 shadow-xs space-y-2.5">
              {/* Row 1: Search + More Filters + Sort */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('searchPlaceholder', lang)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D01012]"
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
                  disabled={refreshingWatched || quickCounts.WATCHED === 0}
                  onClick={handleRefreshWatchedPrices}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors shrink-0 ${
                    quickCounts.WATCHED > 0
                      ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-xs'
                      : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                  }`}
                  title={
                    quickCounts.WATCHED > 0
                      ? 'Fetch latest New (BrickVault) & Used (BrickOwl) prices for all starred sets'
                      : lang === 'zh'
                      ? '先点击任意乐高上的 ⭐ 星星关注，再一键刷新市价'
                      : 'Star sets first, then click to refresh their market prices'
                  }
                >
                  {refreshingWatched ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {refreshingWatched && refreshProgress
                      ? `${t('refreshingPrices', lang)} ${refreshProgress.done}/${refreshProgress.total}...`
                      : `${t('refreshWatched', lang)} (${quickCounts.WATCHED})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors shrink-0 ${
                    showFilters || activeDropdownCount > 0
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>
                    {t('filters', lang)}
                    {activeDropdownCount > 0 ? ` (${activeDropdownCount})` : ''}
                  </span>
                </button>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortField)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                >
                  <option value="purchase_date_desc">{t('sortDateDesc', lang)}</option>
                  <option value="purchase_date_asc">{t('sortDateAsc', lang)}</option>
                  <option value="purchase_price_desc">{t('sortPaidDesc', lang)}</option>
                  <option value="market_price_desc">{t('sortMarketDesc', lang)}</option>
                  <option value="roi_desc">{t('sortRoiDesc', lang)}</option>
                  <option value="pieces_desc">{t('sortPiecesDesc', lang)}</option>
                  <option value="set_number_asc">{t('sortSetAsc', lang)}</option>
                </select>

                {/* 3-Way View Switcher: Card Grid / 2-Col Gallery Wall / Compact List (Mobile + Desktop!) */}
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
                      viewMode === 'gallery'
                        ? 'bg-white shadow-xs text-slate-900'
                        : 'text-slate-500'
                    }`}
                    title={lang === 'zh' ? '双列图鉴墙' : 'Photo Gallery Wall'}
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

              {/* Row 2: Always-visible 1-Tap Quick Filter Pills (Horizontally scrollable on mobile) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5">
                <button
                  type="button"
                  onClick={() => selectQuickPill('ALL')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                    quickPill === 'ALL' && conditionFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t('allQuick', lang)} ({quickCounts.ALL})
                </button>

                <button
                  type="button"
                  onClick={() => selectQuickPill('WATCHED')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                    quickPill === 'WATCHED'
                      ? 'bg-amber-500 text-white'
                      : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <Star
                    className={`w-3 h-3 ${
                      quickPill === 'WATCHED' ? 'fill-white text-white' : 'fill-amber-400 text-amber-500'
                    }`}
                  />
                  {t('watchedQuick', lang)} ({quickCounts.WATCHED})
                </button>

                {quickCounts.FREE_GWP > 0 && (
                  <button
                    type="button"
                    onClick={() => selectQuickPill('FREE_GWP')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                      quickPill === 'FREE_GWP'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    <Gift className="w-3 h-3" />
                    {t('gwpQuick', lang)} ({quickCounts.FREE_GWP})
                  </button>
                )}

                {visibleQuickConditions.map((cond) => {
                  const count = quickCounts[cond] ?? 0;
                  if (count === 0 && quickPill !== cond) return null;
                  const active = quickPill === cond;
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => selectQuickPill(cond)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                        active
                          ? 'bg-[#D01012] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {labelCondition(cond, lang)} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Active Secondary Filter Chips (Store / Theme / Category) */}
              {(storeFilter !== 'ALL' || themeFilter !== 'ALL' || categoryFilter !== 'ALL') && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {storeFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setStoreFilter('ALL')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium"
                    >
                      {t('store', lang)}: {labelStore(storeFilter, lang)} <X className="w-3 h-3" />
                    </button>
                  )}
                  {themeFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setThemeFilter('ALL')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium"
                    >
                      {t('theme', lang)}: {themeFilter} <X className="w-3 h-3" />
                    </button>
                  )}
                  {categoryFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('ALL')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium"
                    >
                      {t('category', lang)}: {labelCategory(categoryFilter, lang)}{' '}
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Expandable Deep Filter Controls (Store, Theme, Category, Hide Archived) */}
              {showFilters && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2.5 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {t('store', lang)}
                    </label>
                    <select
                      value={storeFilter}
                      onChange={(e) => setStoreFilter(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">{t('allStores', lang)}</option>
                      {uniqueStores.map((st) => (
                        <option key={st} value={st}>
                          {labelStore(st, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {t('theme', lang)}
                    </label>
                    <select
                      value={themeFilter}
                      onChange={(e) => setThemeFilter(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">{t('allThemes', lang)}</option>
                      {uniqueThemes.map((th) => (
                        <option key={th} value={th}>
                          {th}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {t('category', lang)}
                    </label>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value as LegoCategory | 'ALL')}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">{t('allCategories', lang)}</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {labelCategory(cat, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setHideArchived((v) => !v)}
                      className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        hideArchived
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {hideArchived ? t('hidingArchived', lang) : t('hideArchived', lang)}
                    </button>
                    {wishlistCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setIncludeWishlistInCollection((v) => !v)}
                        className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          includeWishlistInCollection
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                        }`}
                      >
                        {includeWishlistInCollection
                          ? t('showingWishlistInCollection', lang)
                          : t('showWishlistInCollection', lang)}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Inventory Listing */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                {t('loadingCollection', lang)}
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 px-6 text-center space-y-3">
                <p className="text-base font-semibold text-slate-800">
                  {sets.length === 0 ? t('vaultEmpty', lang) : t('noMatches', lang)}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {sets.length === 0 ? t('vaultEmptyDesc', lang) : t('noMatchesDesc', lang)}
                </p>
                {sets.length === 0 ? (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D01012] text-white text-xs font-semibold hover:bg-[#b50e10]"
                  >
                    <Plus className="w-4 h-4" />
                    {t('addFirstSet', lang)}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    {t('resetFilters', lang)}
                  </button>
                )}
              </div>
            ) : viewMode === 'table' ? (
              <SetTable
                sets={filteredSets}
                lang={lang}
                externalSortKey={sortBy}
                onEdit={openEditModal}
                onDelete={handleDeleteSet}
                onToggleWatch={handleToggleWatch}
              />
            ) : viewMode === 'gallery' ? (
              <SetGallery
                sets={filteredSets}
                lang={lang}
                onEdit={openEditModal}
                onToggleWatch={handleToggleWatch}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredSets.map((set) => (
                  <SetCard
                    key={set.id}
                    set={set}
                    lang={lang}
                    onEdit={openEditModal}
                    onDelete={handleDeleteSet}
                    onToggleWatch={handleToggleWatch}
                    onQuickPriceUpdate={handleQuickPriceUpdate}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Clean, compact, 3 tabs + context-aware + button) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 pt-2 pb-safe flex items-center justify-around">
        <button
          type="button"
          onClick={() => setActiveTab('collection')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'collection' ? 'text-[#D01012]' : 'text-slate-500'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>{t('collection', lang)}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('wishlist')}
          className={`relative flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'wishlist' ? 'text-rose-600' : 'text-slate-500'
          }`}
        >
          <Heart className={`w-5 h-5 ${activeTab === 'wishlist' ? 'fill-rose-500' : ''}`} />
          <span>{t('wishlistTab', lang)}</span>
          {wishlistCount > 0 && (
            <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
              {wishlistCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={activeTab === 'wishlist' ? openAddWishlistModal : openAddModal}
          className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-2xl text-white text-xs font-bold shadow-md active:scale-95 transition-transform ${
            activeTab === 'wishlist'
              ? 'bg-rose-600 shadow-rose-600/25'
              : 'bg-[#D01012] shadow-red-600/25'
          }`}
          aria-label={activeTab === 'wishlist' ? 'Add to Wishlist' : 'Add LEGO Set'}
        >
          <Plus className="w-4 h-4" />
          <span>{activeTab === 'wishlist' ? t('wishlistTab', lang) : t('addSet', lang)}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'analytics' ? 'text-[#D01012]' : 'text-slate-500'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span>{t('analytics', lang)}</span>
        </button>
      </nav>

      {/* Modals */}
      {formOpen && (
        <SetFormModal
          initialSet={editingSet}
          promotingFromWishlist={promotingFromWishlist}
          existingSets={sets}
          lang={lang}
          onClose={() => {
            setFormOpen(false);
            setPromotingFromWishlist(false);
          }}
          onSave={handleSaveSet}
          onSaveMany={handleSaveMany}
          onSplitOne={handleSplitOneCopy}
          onDelete={handleDeleteSet}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {wishlistModalOpen && (
        <WishlistModal
          initialSet={editingWishlistSet}
          existingSets={sets}
          lang={lang}
          onClose={() => setWishlistModalOpen(false)}
          onSave={handleSaveSet}
          onDelete={handleDeleteSet}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {importOpen && (
        <BatchImportModal
          existingSets={sets}
          lang={lang}
          onClose={() => setImportOpen(false)}
          onImport={handleBatchImport}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          sets={sets}
          lang={lang}
          storageMode={storageMode}
          userEmail={userEmail}
          onClose={() => setSettingsOpen(false)}
          onImportJson={async (raw) => {
            await importSetsFromJson(raw);
            await refreshData();
          }}
          onClearLocal={async () => {
            await clearAllLocalSets();
            await refreshData();
          }}
          onRestoreDemo={async () => {
            await restoreDemoLocalSets();
            await refreshData();
          }}
          onAuthChanged={refreshData}
        />
      )}
    </div>
  );
}
