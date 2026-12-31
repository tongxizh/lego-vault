import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  ExternalLink,
  Loader2,
  RefreshCw,
  Scissors,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CONDITIONS,
  THEME_PRESETS,
  US_STORE_PRESETS,
  isFragmentedChinaStore,
  isFreeCategory,
  type LegoCategory,
  type LegoCondition,
  type LegoSet,
  type LegoSetInput,
} from '../types';
import { getMarketPriceLinks, normalizeSetNumber } from '../lib/marketLinks';
import { lookupSetOnRebrickable } from '../lib/rebrickable';
import { fetchLiveMarketPrice } from '../lib/marketPrice';
import {
  SUPPORTED_CURRENCIES,
  convertForeignToUsd,
  fetchUsdFxRate,
  getCurrencyMeta,
  mergeOriginalCurrencyNote,
  type FxRateResult,
  type SupportedCurrency,
} from '../lib/fx';
import { formatUSD } from '../lib/format';
import { labelCategory, labelCondition, labelStore, t, type Lang } from '../lib/i18n';

interface SetFormModalProps {
  initialSet: LegoSet | null;
  promotingFromWishlist?: boolean;
  existingSets: LegoSet[];
  lang: Lang;
  onClose: () => void;
  onSave: (input: LegoSetInput) => Promise<void>;
  onSaveMany?: (inputs: LegoSetInput[]) => Promise<void>;
  onSplitOne?: (original: LegoSet, newCondition: LegoCondition) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onOpenSettings: () => void;
}

export function SetFormModal({
  initialSet,
  promotingFromWishlist = false,
  existingSets,
  lang,
  onClose,
  onSave,
  onSaveMany,
  onSplitOne,
  onDelete,
  onOpenSettings,
}: SetFormModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [setNumber, setSetNumber] = useState(initialSet?.set_number ?? '');
  const [name, setName] = useState(initialSet?.name ?? '');
  const [theme, setTheme] = useState(initialSet?.theme ?? 'Icons');
  const [category, setCategory] = useState<LegoCategory>(initialSet?.category ?? 'Purchase');
  const [releaseYear, setReleaseYear] = useState(
    initialSet?.release_year != null ? String(initialSet.release_year) : ''
  );
  const [pieces, setPieces] = useState(
    initialSet?.pieces != null ? String(initialSet.pieces) : ''
  );
  const [imageUrl, setImageUrl] = useState(initialSet?.image_url ?? '');

  const [purchaseDate, setPurchaseDate] = useState(
    promotingFromWishlist ? today : initialSet?.purchase_date ?? today
  );
  const [dateNotSure, setDateNotSure] = useState(
    promotingFromWishlist
      ? false
      : initialSet
      ? initialSet.purchase_date === null || initialSet.purchase_date === ''
      : false
  );
  const [purchasePrice, setPurchasePrice] = useState(
    promotingFromWishlist ? '' : initialSet ? String(initialSet.purchase_price) : ''
  );
  const [retailPrice, setRetailPrice] = useState(
    initialSet?.retail_price != null ? String(initialSet.retail_price) : ''
  );
  const [marketPriceNew, setMarketPriceNew] = useState(
    initialSet?.market_price_new != null
      ? String(initialSet.market_price_new)
      : initialSet?.condition === 'Sealed (MISB)' && initialSet.market_price != null
      ? String(initialSet.market_price)
      : ''
  );
  const [marketPriceUsed, setMarketPriceUsed] = useState(
    initialSet?.market_price_used != null
      ? String(initialSet.market_price_used)
      : initialSet && initialSet.condition !== 'Sealed (MISB)' && initialSet.market_price != null
      ? String(initialSet.market_price)
      : ''
  );
  const [soldPrice, setSoldPrice] = useState(
    initialSet?.sold_price != null ? String(initialSet.sold_price) : ''
  );
  const [soldDate, setSoldDate] = useState(initialSet?.sold_date ?? today);
  const [isWatched, setIsWatched] = useState<boolean>(initialSet?.is_watched ?? false);
  const [priceSource, setPriceSource] = useState<string>(initialSet?.price_source ?? '');
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [priceFetchMsg, setPriceFetchMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [store, setStore] = useState(
    promotingFromWishlist || initialSet?.store === 'Wishlist'
      ? 'LEGO.com'
      : initialSet?.store ?? 'LEGO.com'
  );
  const [customStore, setCustomStore] = useState(
    !promotingFromWishlist &&
      initialSet &&
      initialSet.store !== 'Wishlist' &&
      !US_STORE_PRESETS.includes(initialSet.store as (typeof US_STORE_PRESETS)[number])
      ? initialSet.store
      : ''
  );
  const [quantity, setQuantity] = useState(initialSet ? String(initialSet.quantity) : '1');
  const [condition, setCondition] = useState<LegoCondition>(
    promotingFromWishlist ? 'Sealed (MISB)' : initialSet?.condition ?? 'Sealed (MISB)'
  );
  const [location, setLocation] = useState(initialSet?.location ?? '');
  const [notes, setNotes] = useState(initialSet?.notes ?? '');

  // Multi-currency input helper (converts foreign amount -> canonical USD on entry; market prices stay USD)
  const [inputCurrency, setInputCurrency] = useState<SupportedCurrency>('USD');
  const [foreignAmount, setForeignAmount] = useState<string>('');
  const foreignAmountRef = useRef<string>('');
  const [fxRate, setFxRate] = useState<FxRateResult | null>(null);
  const [loadingFx, setLoadingFx] = useState(false);
  const [saveOrigCurrencyNote, setSaveOrigCurrencyNote] = useState(true);

  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Split mixed conditions when adding quantity >= 2 (e.g., 2 Sealed + 1 Built)
  const [splitOnAdd, setSplitOnAdd] = useState(false);
  const [splitSecondQty, setSplitSecondQty] = useState(1);
  const [splitSecondCondition, setSplitSecondCondition] = useState<LegoCondition>('Built');

  // Split 1 copy out of an existing set (quantity >= 2) into a new condition
  const [splitOneTarget, setSplitOneTarget] = useState<LegoCondition>(
    initialSet?.condition === 'Sealed (MISB)' ? 'In Progress' : 'Built'
  );
  const [splittingOne, setSplittingOne] = useState(false);

  const parsedTotalQty = Math.max(1, Number(quantity) || 1);
  const clampedSecondQty = Math.min(Math.max(1, splitSecondQty), Math.max(1, parsedTotalQty - 1));
  const firstGroupQty = Math.max(1, parsedTotalQty - clampedSecondQty);

  const isCustomStore =
    store === 'Other' ||
    !US_STORE_PRESETS.includes(store as (typeof US_STORE_PRESETS)[number]);

  const isChinaStoreSelected =
    store === 'China Online Stores' ||
    isFragmentedChinaStore(store) ||
    (isCustomStore && isFragmentedChinaStore(customStore));

  // Fetch live or purchase-date historical FX rate whenever foreign currency or purchase date changes
  useEffect(() => {
    if (inputCurrency === 'USD') {
      setFxRate(null);
      setLoadingFx(false);
      return;
    }
    let cancelled = false;
    setLoadingFx(true);
    const effectiveDate = dateNotSure ? null : purchaseDate;
    fetchUsdFxRate(inputCurrency, effectiveDate)
      .then((res) => {
        if (cancelled) return;
        setFxRate(res);
        setLoadingFx(false);
        const latestForeign = foreignAmountRef.current;
        const amt = Number(latestForeign);
        if (latestForeign.trim() !== '' && Number.isFinite(amt) && amt >= 0) {
          setPurchasePrice(String(convertForeignToUsd(amt, res)));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingFx(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inputCurrency, purchaseDate, dateNotSure]);

  function handleForeignAmountChange(val: string) {
    foreignAmountRef.current = val;
    setForeignAmount(val);
    if (val.trim() === '') {
      setPurchasePrice('');
      return;
    }
    const amt = Number(val);
    if (fxRate && Number.isFinite(amt) && amt >= 0) {
      setPurchasePrice(String(convertForeignToUsd(amt, fxRate)));
    }
  }

  async function handleRefreshFx() {
    if (inputCurrency === 'USD' || loadingFx) return;
    setLoadingFx(true);
    try {
      const res = await fetchUsdFxRate(inputCurrency, dateNotSure ? null : purchaseDate, true);
      setFxRate(res);
      const amt = Number(foreignAmount);
      if (foreignAmount.trim() !== '' && Number.isFinite(amt) && amt >= 0) {
        setPurchasePrice(String(convertForeignToUsd(amt, res)));
      }
    } finally {
      setLoadingFx(false);
    }
  }

  const marketLinks = setNumber.trim() ? getMarketPriceLinks(setNumber, name) : [];

  // Duplicate prevention check when adding a new set
  const matchingExisting = useMemo(() => {
    if (initialSet || !setNumber.trim()) return [];
    const targetBase = normalizeSetNumber(setNumber).base;
    if (!targetBase) return [];
    return existingSets.filter((s) => normalizeSetNumber(s.set_number).base === targetBase);
  }, [initialSet, setNumber, existingSets]);

  async function handleFetchLivePrice() {
    if (!setNumber.trim()) {
      setPriceFetchMsg({ type: 'error', text: 'Enter a LEGO set number first.' });
      return;
    }
    setFetchingPrice(true);
    setPriceFetchMsg(null);
    try {
      const data = await fetchLiveMarketPrice(setNumber);
      if (data.market_price_new != null) setMarketPriceNew(String(data.market_price_new));
      if (data.market_price_used != null) setMarketPriceUsed(String(data.market_price_used));
      if (!retailPrice.trim() && data.retail_price_usd != null) {
        setRetailPrice(String(data.retail_price_usd));
      }
      setPriceSource(data.price_source || 'BrickVault + BrickOwl');
      const parts: string[] = [];
      if (data.market_price_new != null) {
        parts.push(`New ${formatUSD(data.market_price_new)} (${data.sources.new ?? 'Live'})`);
      }
      if (data.market_price_used != null) {
        parts.push(`Used ${formatUSD(data.market_price_used)} (${data.sources.used ?? 'BrickOwl'})`);
      }
      setPriceFetchMsg({
        type: 'success',
        text: parts.join(' · ') || 'Updated live market prices.',
      });
    } catch (err) {
      setPriceFetchMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch live price.',
      });
    } finally {
      setFetchingPrice(false);
    }
  }

  async function handleAutoFill() {
    if (!setNumber.trim()) {
      setLookupMsg({ type: 'error', text: 'Enter a LEGO set number first (e.g., 10316).' });
      return;
    }
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const info = await lookupSetOnRebrickable(setNumber);
      setSetNumber(info.set_number);
      if (info.name) setName(info.name);
      if (info.theme) {
        setTheme(info.theme);
        if (
          info.theme.toLowerCase().includes('promotional') &&
          (!purchasePrice.trim() || Number(purchasePrice) === 0)
        ) {
          setCategory('GWP');
          setPurchasePrice('0');
        }
      }
      if (info.release_year) setReleaseYear(String(info.release_year));
      if (info.pieces) setPieces(String(info.pieces));
      if (info.image_url) setImageUrl(info.image_url);
      if (info.retail_price_usd != null && (!initialSet || !retailPrice.trim())) {
        setRetailPrice(String(info.retail_price_usd));
      }
      setLookupMsg({
        type: 'success',
        text: `Loaded "${info.name}" (${info.pieces ?? '?'} pcs${
          info.retail_price_usd != null ? ` · MSRP $${info.retail_price_usd.toFixed(2)}` : ''
        })!`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lookup failed';
      if (msg === 'NO_API_KEY') {
        setLookupMsg({
          type: 'info',
          text: 'Add your free Rebrickable API Key in Settings to enable 1-click Auto-Fill.',
        });
      } else {
        setLookupMsg({ type: 'error', text: msg });
      }
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!setNumber.trim() || !name.trim()) return;
    setSaving(true);

    const parsedMarketNew = marketPriceNew.trim() !== '' ? Number(marketPriceNew) : null;
    const parsedMarketUsed = marketPriceUsed.trim() !== '' ? Number(marketPriceUsed) : null;
    const prefersNew = condition === 'Sealed (MISB)' || condition === 'Wishlist';
    const parsedMarket = prefersNew
      ? parsedMarketNew ?? parsedMarketUsed
      : parsedMarketUsed ?? parsedMarketNew;
    const marketChanged =
      parsedMarketNew !== initialSet?.market_price_new ||
      parsedMarketUsed !== initialSet?.market_price_used ||
      parsedMarket !== initialSet?.market_price;

    const finalStore = isCustomStore && customStore.trim() ? customStore.trim() : store;
    const parsedForeignAmt = Number(foreignAmount);
    const finalNotes =
      saveOrigCurrencyNote &&
      inputCurrency !== 'USD' &&
      fxRate &&
      foreignAmount.trim() !== '' &&
      Number.isFinite(parsedForeignAmt) &&
      parsedForeignAmt > 0
        ? mergeOriginalCurrencyNote(notes.trim(), inputCurrency, parsedForeignAmt, fxRate.perUsd)
        : notes.trim();

    const makePayloadForCondition = (
      targetCondition: LegoCondition,
      targetQty: number,
      includeId: boolean
    ): LegoSetInput => {
      const prefNew = targetCondition === 'Sealed (MISB)' || targetCondition === 'Wishlist';
      const effMarket = prefNew
        ? parsedMarketNew ?? parsedMarketUsed
        : parsedMarketUsed ?? parsedMarketNew;
      const effSold =
        targetCondition === 'Sold' && soldPrice.trim() !== '' ? Number(soldPrice) : null;
      const effSoldDate = targetCondition === 'Sold' ? soldDate || today : null;

      return {
        ...(includeId && initialSet ? { id: initialSet.id } : {}),
        set_number: setNumber.trim(),
        name: name.trim(),
        theme: theme.trim() || 'Other',
        category,
        release_year: releaseYear.trim() ? Number(releaseYear) : null,
        pieces: pieces.trim() ? Number(pieces) : null,
        image_url: imageUrl.trim(),
        purchase_date: dateNotSure ? null : purchaseDate || null,
        purchase_price: purchasePrice.trim() ? Number(purchasePrice) : 0,
        retail_price: retailPrice.trim() ? Number(retailPrice) : null,
        market_price: effMarket,
        market_price_new: parsedMarketNew,
        market_price_used: parsedMarketUsed,
        market_price_updated_at:
          effMarket != null
            ? marketChanged
              ? today
              : initialSet?.market_price_updated_at ?? today
            : null,
        price_source: effMarket != null ? priceSource || 'Manual' : '',
        is_watched: isWatched,
        sold_price: effSold,
        sold_date: effSoldDate,
        store: finalStore,
        quantity: targetQty,
        condition: targetCondition,
        location: location.trim(),
        notes: finalNotes,
      };
    };

    try {
      if (!initialSet && splitOnAdd && parsedTotalQty >= 2 && onSaveMany) {
        const groupA = makePayloadForCondition(condition, firstGroupQty, false);
        const groupB = makePayloadForCondition(splitSecondCondition, clampedSecondQty, false);
        await onSaveMany([groupA, groupB]);
      } else {
        await onSave(makePayloadForCondition(condition, parsedTotalQty, true));
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleSplitOneClick() {
    if (!initialSet || !onSplitOne || initialSet.quantity < 2 || splittingOne) return;
    setSplittingOne(true);
    try {
      await onSplitOne(initialSet, splitOneTarget);
      onClose();
    } finally {
      setSplittingOne(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Sticky Top Header with Quick Save button (no need to scroll down!) */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-100 shrink-0 bg-white">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {promotingFromWishlist && initialSet
                ? `${t('markAsPurchased', lang)} #${initialSet.set_number}`
                : initialSet
                ? `${t('editSetTitle', lang)} #${initialSet.set_number}`
                : t('addNewSet', lang)}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">
              {t('formSubtitle', lang)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              form="lego-set-form"
              disabled={saving}
              className="px-3.5 py-1.5 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-xs font-semibold shadow-xs disabled:opacity-60"
            >
              {saving
                ? t('saving', lang)
                : initialSet
                ? t('save', lang)
                : t('addToVault', lang)}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <form
          id="lego-set-form"
          onSubmit={handleSubmit}
          className="overflow-y-auto p-4 sm:p-5 space-y-5 flex-1"
        >
          {/* Spotlight Set # + Auto-Fill */}
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-amber-900">
              {t('setNumberLabel', lang)}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={setNumber}
                onChange={(e) => setSetNumber(e.target.value)}
                placeholder="e.g., 10316 or 75192"
                className="flex-1 px-3 py-2 bg-white border border-amber-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
              <button
                type="button"
                onClick={handleAutoFill}
                disabled={lookingUp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-60 shrink-0"
              >
                {lookingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#FFD500]" />
                )}
                <span>{t('autoFill', lang)}</span>
              </button>
            </div>

            {lookupMsg && (
              <div
                className={`text-xs flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg ${
                  lookupMsg.type === 'success'
                    ? 'bg-emerald-100 text-emerald-800'
                    : lookupMsg.type === 'info'
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                <span>{lookupMsg.text}</span>
                {lookupMsg.type === 'info' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="underline font-semibold shrink-0"
                  >
                    Open Settings
                  </button>
                )}
              </div>
            )}
            {matchingExisting.length > 0 && (
              <div className="bg-amber-100/90 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {t('duplicateTitle', lang)} ({matchingExisting.length})
                  </span>
                </div>
                <ul className="space-y-0.5 pl-5 list-disc text-[11px] text-amber-900">
                  {matchingExisting.map((ex) => (
                    <li key={ex.id}>
                      <strong>{ex.name}</strong> · {labelCondition(ex.condition, lang)} · ×
                      {ex.quantity} · {ex.store} · {ex.purchase_date || t('dateUnknown', lang)} ·{' '}
                      {formatUSD(ex.purchase_price)}
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-amber-800">{t('duplicateHint', lang)}</p>
              </div>
            )}
          </div>

          {/* Basic Set Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t('setNameLabel', lang)}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., The Lord of the Rings: Rivendell"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Theme</label>
              <input
                list="lego-themes"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="Star Wars, Icons, Technic..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
              <datalist id="lego-themes">
                {THEME_PRESETS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pieces</label>
                <input
                  type="number"
                  min="1"
                  value={pieces}
                  onChange={(e) => setPieces(e.target.value)}
                  placeholder="e.g., 6167"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Year</label>
                <input
                  type="number"
                  min="1958"
                  max="2035"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  placeholder="2025"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
            </div>
          </div>

          {/* Purchase Ledger */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              {t('purchaseSection', lang)}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('category', lang)} *
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value as LegoCategory;
                    setCategory(next);
                    if (isFreeCategory(next) && (!purchasePrice.trim() || !initialSet)) {
                      setPurchasePrice('0');
                    }
                    if (next === 'Gift' && !initialSet) {
                      setStore('Gift');
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {labelCategory(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t('dateAcquiredLabel', lang)}
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dateNotSure}
                      onChange={(e) => setDateNotSure(e.target.checked)}
                      className="rounded border-slate-300 text-[#D01012]"
                    />
                    <span>{t('notSureDate', lang)}</span>
                  </label>
                </div>
                <input
                  type="date"
                  disabled={dateNotSure}
                  required={!dateNotSure}
                  value={dateNotSure ? '' : purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012] disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {t('pricePaidLabel', lang)}
                    {isFreeCategory(category) ? ' · 0' : ' *'}
                  </label>
                  <select
                    value={inputCurrency}
                    onChange={(e) => setInputCurrency(e.target.value as SupportedCurrency)}
                    aria-label={t('currencyLabel', lang)}
                    className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    {SUPPORTED_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} ({cur.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Store *</label>
                <select
                  value={
                    US_STORE_PRESETS.includes(store as (typeof US_STORE_PRESETS)[number])
                      ? store
                      : 'Other'
                  }
                  onChange={(e) => {
                    const nextStore = e.target.value;
                    setStore(nextStore);
                    // Convenience: when adding a new set from China Online Stores with empty price, auto-switch to CNY
                    if (
                      nextStore === 'China Online Stores' &&
                      (!initialSet || promotingFromWishlist) &&
                      inputCurrency === 'USD' &&
                      !purchasePrice.trim()
                    ) {
                      setInputCurrency('CNY');
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                >
                  {US_STORE_PRESETS.map((s) => (
                    <option key={s} value={s}>
                      {labelStore(s, lang)}
                    </option>
                  ))}
                </select>
              </div>

              {isCustomStore && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Custom Store Name
                  </label>
                  <input
                    type="text"
                    value={customStore}
                    onChange={(e) => setCustomStore(e.target.value)}
                    placeholder="e.g., Local Brick Shop"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('condition', lang)}
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as LegoCondition)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {labelCondition(c, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Official MSRP ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
            </div>

            {/* Smart 1-tap RMB hint when China store selected while currency is still USD */}
            {isChinaStoreSelected && inputCurrency === 'USD' && !isFreeCategory(category) && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setInputCurrency('CNY')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold transition-colors"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{t('fxChinaHint', lang)}</span>
                </button>
              </div>
            )}

            {/* Multi-Currency Instant Converter Panel (converts foreign -> USD; market prices remain pure USD) */}
            {inputCurrency !== 'USD' && (
              <div className="mt-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>
                      {t('foreignAmountLabel', lang)} ({getCurrencyMeta(inputCurrency).code})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-indigo-700">
                    {loadingFx ? (
                      <span className="inline-flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        {lang === 'zh' ? '获取汇率中...' : 'Fetching FX...'}
                      </span>
                    ) : fxRate ? (
                      <>
                        <span className="font-mono font-semibold">
                          1 USD = {fxRate.perUsd.toFixed(inputCurrency === 'JPY' ? 1 : 2)}{' '}
                          {inputCurrency}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-indigo-200 text-[10px] font-medium">
                          {!fxRate.isLive
                            ? t('fxFallbackLabel', lang)
                            : fxRate.isHistorical
                            ? `${t('fxHistoricalLabel', lang)} · ${fxRate.rateDate}`
                            : `${t('fxLiveLabel', lang)} · ${fxRate.rateDate}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRefreshFx()}
                          className="p-1 rounded hover:bg-indigo-100 text-indigo-700"
                          title={lang === 'zh' ? '刷新汇率' : 'Refresh FX rate'}
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-indigo-600">
                      {getCurrencyMeta(inputCurrency).symbol}
                    </span>
                    <input
                      type="number"
                      step={inputCurrency === 'JPY' ? '1' : '0.01'}
                      min="0"
                      value={foreignAmount}
                      onChange={(e) => handleForeignAmountChange(e.target.value)}
                      placeholder={
                        inputCurrency === 'CNY'
                          ? lang === 'zh'
                            ? '输入人民币实付金额，如 1999'
                            : 'e.g., 1999 CNY'
                          : `Amount in ${inputCurrency}`
                      }
                      className="w-full pl-8 pr-12 py-2 bg-white border border-indigo-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                      {inputCurrency}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-indigo-200/80 text-xs">
                    <span className="text-slate-500">
                      {lang === 'zh' ? '自动折算入账 (USD)' : 'Converted Ledger (USD)'}
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {purchasePrice.trim() ? formatUSD(Number(purchasePrice)) : '$0.00'}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-indigo-900 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveOrigCurrencyNote}
                    onChange={(e) => setSaveOrigCurrencyNote(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600"
                  />
                  <span>{t('fxSaveOrigNote', lang)}</span>
                </label>
              </div>
            )}

            {/* Split Mixed Conditions when ADDING quantity >= 2 */}
            {!initialSet && parsedTotalQty >= 2 && onSaveMany && (
              <div className="mt-3 bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-sky-950 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={splitOnAdd}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSplitOnAdd(next);
                      if (next && splitSecondCondition === condition) {
                        setSplitSecondCondition(
                          condition === 'Sealed (MISB)' ? 'Built' : 'Sealed (MISB)'
                        );
                      }
                    }}
                    className="rounded border-sky-300 text-[#D01012]"
                  />
                  <Scissors className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>{t('splitOnAddToggle', lang)}</span>
                </label>

                {splitOnAdd && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div className="bg-white border border-sky-200 rounded-lg p-2.5 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {t('splitGroupA', lang)}: ×{firstGroupQty}
                      </div>
                      <div className="text-xs font-bold text-slate-900">
                        {labelCondition(condition, lang)}
                      </div>
                    </div>

                    <div className="bg-white border border-sky-200 rounded-lg p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {t('splitGroupB', lang)}
                        </span>
                        <div className="inline-flex items-center gap-1 text-xs">
                          <span className="text-slate-400">×</span>
                          <input
                            type="number"
                            min={1}
                            max={parsedTotalQty - 1}
                            value={clampedSecondQty}
                            onChange={(e) => setSplitSecondQty(Number(e.target.value) || 1)}
                            className="w-14 px-2 py-0.5 border border-slate-300 rounded text-center font-semibold"
                          />
                        </div>
                      </div>
                      <select
                        value={splitSecondCondition}
                        onChange={(e) => setSplitSecondCondition(e.target.value as LegoCondition)}
                        className="w-full px-2 py-1 border border-slate-300 rounded-lg text-xs bg-white"
                      >
                        {CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {labelCondition(c, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Split 1 Copy out of an EXISTING set (quantity >= 2) */}
            {initialSet && initialSet.quantity >= 2 && onSplitOne && (
              <div className="mt-3 bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-950">
                  <Scissors className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>{t('splitOneTitle', lang)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={splitOneTarget}
                    onChange={(e) => setSplitOneTarget(e.target.value as LegoCondition)}
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 border border-sky-300 rounded-xl text-xs bg-white"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {labelCondition(c, lang)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={splittingOne}
                    onClick={handleSplitOneClick}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold disabled:opacity-60 shrink-0"
                  >
                    {splittingOne ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Scissors className="w-3.5 h-3.5" />
                    )}
                    <span>{splittingOne ? t('splitting', lang) : t('splitOneBtn', lang)}</span>
                  </button>
                </div>
              </div>
            )}

            {condition === 'Sold' && (
              <div className="mt-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    Sold Price ($ / unit)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={soldPrice}
                    onChange={(e) => setSoldPrice(e.target.value)}
                    placeholder="Actual sale proceeds"
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    Sold Date
                  </label>
                  <input
                    type="date"
                    value={soldDate}
                    onChange={(e) => setSoldDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Market Price Valuation */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('marketSection', lang)}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {setNumber.trim() && (
                  <button
                    type="button"
                    disabled={fetchingPrice}
                    onClick={handleFetchLivePrice}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold disabled:opacity-60"
                  >
                    {fetchingPrice ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3 text-[#FFD500]" />
                    )}
                    <span>
                      {fetchingPrice ? t('fetchingPrice', lang) : t('fetchLivePrice', lang)}
                    </span>
                  </button>
                )}
                {marketLinks.slice(0, 3).map((link) => (
                  <a
                    key={link.shortLabel}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium"
                  >
                    {link.shortLabel}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>

            {priceFetchMsg && (
              <div
                className={`text-xs px-2.5 py-1.5 rounded-lg ${
                  priceFetchMsg.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border border-rose-200 text-rose-800'
                }`}
              >
                {priceFetchMsg.text}
              </div>
            )}

            {/* Star Market Watch Toggle */}
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/70 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isWatched}
                onChange={(e) => setIsWatched(e.target.checked)}
                className="mt-0.5 rounded border-amber-300 text-amber-500"
              />
              <div className="text-xs">
                <span className="font-semibold text-amber-950 inline-flex items-center gap-1">
                  <Star
                    className={`w-3.5 h-3.5 ${
                      isWatched ? 'text-amber-500 fill-amber-400' : 'text-amber-600'
                    }`}
                  />
                  {t('watchLabel', lang)}
                </span>
                <p className="text-[11px] text-amber-800/80 mt-0.5">{t('watchHint', lang)}</p>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('newMarketLabel', lang)}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={marketPriceNew}
                  onChange={(e) => setMarketPriceNew(e.target.value)}
                  placeholder="BrickLink New avg"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('usedMarketLabel', lang)}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={marketPriceUsed}
                  onChange={(e) => setMarketPriceUsed(e.target.value)}
                  placeholder="BrickLink Used avg"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('locationLabel', lang)}
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Office Shelf, Closet"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">{t('marketAutoHint', lang)}</p>
          </div>

          {/* Image & Notes */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Image URL (auto-filled by Rebrickable or paste any link)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://cdn.rebrickable.com/media/sets/10316-1.jpg"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="GWP included, box condition, discount code..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
            </div>
          </div>

        </form>

        {/* Pinned Sticky Bottom Footer (always accessible without scrolling!) */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 pb-safe border-t border-slate-200/80 bg-slate-50/90 shrink-0 gap-2.5">
          <div className="flex items-center gap-1.5">
            {initialSet && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(initialSet.id);
                      onClose();
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                  >
                    {t('confirmDelete', lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-2 text-xs text-slate-500 hover:text-slate-800"
                  >
                    {t('cancel', lang)}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">{t('delete', lang)}</span>
                </button>
              )
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50"
            >
              {t('cancel', lang)}
            </button>
          </div>

          <button
            type="submit"
            form="lego-set-form"
            disabled={saving}
            className="flex-1 sm:flex-none sm:min-w-[160px] px-5 py-2.5 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-sm font-bold shadow-xs disabled:opacity-60 text-center"
          >
            {saving
              ? t('saving', lang)
              : initialSet
              ? t('saveChanges', lang)
              : !initialSet && splitOnAdd && parsedTotalQty >= 2
              ? `${t('addToVault', lang)} (${firstGroupQty} + ${clampedSecondQty})`
              : t('addToVault', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}
