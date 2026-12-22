import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Cloud,
  Database,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CATEGORIES,
  CONDITIONS,
  getEffectiveMarketPrice,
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
import { calcRoi } from './lib/format';
import { DashboardStats } from './components/DashboardStats';
import { SetCard } from './components/SetCard';
import { SetTable } from './components/SetTable';
import { SetFormModal } from './components/SetFormModal';
import { SettingsModal } from './components/SettingsModal';
import { BatchImportModal } from './components/BatchImportModal';

type ActiveTab = 'collection' | 'analytics';
type ViewMode = 'grid' | 'table';

export default function App() {
  const [sets, setSets] = useState<LegoSet[]>([]);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demoBanner, setDemoBanner] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('collection');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Search & filters
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState<LegoCondition | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<LegoCategory | 'ALL'>('ALL');
  const [storeFilter, setStoreFilter] = useState<string>('ALL');
  const [themeFilter, setThemeFilter] = useState<string>('ALL');
  const [hideArchived, setHideArchived] = useState(false);
  const [sortBy, setSortBy] = useState<SortField>('purchase_date_desc');
  const [showFilters, setShowFilters] = useState(false);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<LegoSet | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // One-click batch backfill for sets missing box art / pieces
  const [backfilling, setBackfilling] = useState(false);
  const [backfillProgress, setBackfillProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [backfillMsg, setBackfillMsg] = useState<string | null>(null);

  async function refreshData() {
    setLoading(true);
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
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshData();
  }, []);

  const uniqueStores = useMemo(
    () => Array.from(new Set(sets.map((s) => s.store).filter(Boolean))).sort(),
    [sets]
  );

  const uniqueThemes = useMemo(
    () => Array.from(new Set(sets.map((s) => s.theme).filter(Boolean))).sort(),
    [sets]
  );

  const missingMetaSets = useMemo(
    () => sets.filter((s) => !s.image_url || s.pieces == null || s.theme === 'Other'),
    [sets]
  );

  const filteredSets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sets.filter((s) => {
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
        case 'purchase_date_desc':
          return b.purchase_date.localeCompare(a.purchase_date);
        case 'purchase_date_asc':
          return a.purchase_date.localeCompare(b.purchase_date);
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
  }, [sets, search, conditionFilter, categoryFilter, hideArchived, storeFilter, themeFilter, sortBy]);

  async function handleSaveSet(input: LegoSetInput) {
    await saveSet(input);
    await refreshData();
  }

  async function handleDeleteSet(id: string) {
    await removeSet(id);
    await refreshData();
  }

  async function handleQuickPriceUpdate(set: LegoSet, newMarketPrice: number) {
    const today = new Date().toISOString().slice(0, 10);
    const prefersNew = set.condition === 'Sealed (MISB)' || set.condition === 'Wishlist';
    await saveSet({
      ...set,
      market_price: newMarketPrice,
      market_price_new: prefersNew ? newMarketPrice : set.market_price_new,
      market_price_used: !prefersNew ? newMarketPrice : set.market_price_used,
      market_price_updated_at: today,
    });
    await refreshData();
  }

  async function handleBatchImport(rows: LegoSetInput[]) {
    await bulkInsertSets(rows);
    await refreshData();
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
        await saveSet({
          ...s,
          name: s.name.startsWith('LEGO Set #') && info.name ? info.name : s.name,
          theme: s.theme === 'Other' && info.theme ? info.theme : s.theme,
          release_year: s.release_year ?? info.release_year,
          pieces: s.pieces ?? info.pieces,
          image_url: s.image_url || info.image_url,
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
    await refreshData();

    if (missingKey) {
      setBackfillMsg(
        'No Rebrickable API Key found. Add REBRICKABLE_API_KEY in Vercel (permanent) or Settings.'
      );
      setSettingsOpen(true);
    } else {
      setBackfillMsg(`Auto-Filled ${filled} of ${missingMetaSets.length} set(s) with box art & details!`);
    }
  }

  function openAddModal() {
    setEditingSet(null);
    setFormOpen(true);
  }

  function openEditModal(set: LegoSet) {
    setEditingSet(set);
    setFormOpen(true);
  }

  const activeFilterCount =
    (conditionFilter !== 'ALL' ? 1 : 0) +
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (storeFilter !== 'ALL' ? 1 : 0) +
    (themeFilter !== 'ALL' ? 1 : 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24 sm:pb-12">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="BrickVault" className="w-9 h-9 rounded-xl shadow-xs" />
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 leading-none">
                BrickVault
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                Personal LEGO Inventory & Value Ledger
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
              Collection ({sets.length})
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
              Analytics
            </button>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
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
                {storageMode === 'supabase' ? 'Cloud' : 'Local'}
              </span>
              <Settings className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
              title="Batch import from LEGO.com PDF, Quick List, or CSV"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">Import</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Set</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Sample Data Notice */}
        {demoBanner && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              <strong>Sample collection loaded</strong> so you can explore the charts and price
              lookup links right away.
            </span>
            <button
              type="button"
              onClick={async () => {
                await clearAllLocalSets();
                await refreshData();
              }}
              className="px-3 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 shrink-0"
            >
              Clear Samples & Start Fresh
            </button>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs">
            {error}
          </div>
        )}

        {/* One-Click Auto-Fill Missing Box Art / Pieces Banner */}
        {!demoBanner && !loading && missingMetaSets.length > 0 && (
          <div className="bg-sky-50 border border-sky-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
            <span>
              <strong>{missingMetaSets.length} set(s)</strong> are missing box art, theme, or piece
              count.
            </span>
            <button
              type="button"
              disabled={backfilling}
              onClick={handleAutoFillMissing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60 shrink-0"
            >
              {backfilling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD500]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#FFD500]" />
              )}
              <span>
                {backfilling && backfillProgress
                  ? `Auto-Filling ${backfillProgress.done}/${backfillProgress.total}...`
                  : 'Auto-Fill Missing Info'}
              </span>
            </button>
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
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'analytics' ? (
          <DashboardStats sets={sets} compact={false} />
        ) : (
          <>
            {/* Compact KPI Overview */}
            <DashboardStats sets={sets} compact={true} />

            {/* Search, Filter & Sort Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search set #, name, theme, store, notes..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    showFilters || activeFilterCount > 0
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHideArchived((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    hideArchived
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="Hide Sold and Gifted / Lost sets from inventory list"
                >
                  {hideArchived ? 'Hiding Sold/Lost' : 'Hide Sold/Lost'}
                </button>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortField)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                >
                  <option value="purchase_date_desc">Newest Purchased</option>
                  <option value="purchase_date_asc">Oldest Purchased</option>
                  <option value="purchase_price_desc">Highest Price Paid</option>
                  <option value="market_price_desc">Highest Market Value</option>
                  <option value="roi_desc">Best ROI %</option>
                  <option value="pieces_desc">Most Pieces</option>
                  <option value="set_number_asc">Set Number (A–Z)</option>
                </select>

                {/* Grid / Table Toggle (Desktop) */}
                <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg ${
                      viewMode === 'grid' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                    }`}
                    title="Card Grid"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`p-1.5 rounded-lg ${
                      viewMode === 'table' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                    }`}
                    title="Table View"
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Expandable Filter Controls */}
              {showFilters && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Category
                    </label>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value as LegoCategory | 'ALL')}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">All Categories</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Condition
                    </label>
                    <select
                      value={conditionFilter}
                      onChange={(e) => setConditionFilter(e.target.value as LegoCondition | 'ALL')}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">All Conditions</option>
                      {CONDITIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Store
                    </label>
                    <select
                      value={storeFilter}
                      onChange={(e) => setStoreFilter(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">All Stores</option>
                      {uniqueStores.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Theme
                    </label>
                    <select
                      value={themeFilter}
                      onChange={(e) => setThemeFilter(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">All Themes</option>
                      {uniqueThemes.map((th) => (
                        <option key={th} value={th}>
                          {th}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Inventory Listing */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Loading your LEGO collection...
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 px-6 text-center space-y-3">
                <p className="text-base font-semibold text-slate-800">
                  {sets.length === 0
                    ? 'Your BrickVault is empty'
                    : 'No LEGO sets match your current filters'}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {sets.length === 0
                    ? 'Click "Add Set" to record your first LEGO purchase with price, store, and market tracking.'
                    : 'Try clearing your search or filter selections.'}
                </p>
                {sets.length === 0 ? (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D01012] text-white text-xs font-semibold hover:bg-[#b50e10]"
                  >
                    <Plus className="w-4 h-4" />
                    Add Your First Set
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setConditionFilter('ALL');
                      setCategoryFilter('ALL');
                      setStoreFilter('ALL');
                      setThemeFilter('ALL');
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : viewMode === 'table' ? (
              <SetTable sets={filteredSets} onEdit={openEditModal} onDelete={handleDeleteSet} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredSets.map((set) => (
                  <SetCard
                    key={set.id}
                    set={set}
                    onEdit={openEditModal}
                    onDelete={handleDeleteSet}
                    onQuickPriceUpdate={handleQuickPriceUpdate}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (PWA feel) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-6 pt-2 pb-safe flex items-center justify-around">
        <button
          type="button"
          onClick={() => setActiveTab('collection')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'collection' ? 'text-[#D01012]' : 'text-slate-500'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>Collection</span>
        </button>

        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center justify-center w-12 h-12 -mt-6 rounded-2xl bg-[#D01012] text-white shadow-lg shadow-red-600/30 active:scale-95 transition-transform"
          aria-label="Add LEGO Set"
        >
          <Plus className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
            activeTab === 'analytics' ? 'text-[#D01012]' : 'text-slate-500'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span>Analytics</span>
        </button>
      </nav>

      {/* Modals */}
      {formOpen && (
        <SetFormModal
          initialSet={editingSet}
          onClose={() => setFormOpen(false)}
          onSave={handleSaveSet}
          onDelete={handleDeleteSet}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {importOpen && (
        <BatchImportModal
          existingSets={sets}
          onClose={() => setImportOpen(false)}
          onImport={handleBatchImport}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          sets={sets}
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
