import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Heart,
  Loader2,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  THEME_PRESETS,
  isActiveOwnedCondition,
  type LegoSet,
  type LegoSetInput,
} from '../types';
import { getMarketPriceLinks, normalizeSetNumber } from '../lib/marketLinks';
import { lookupSetOnRebrickable } from '../lib/rebrickable';
import { fetchLiveMarketPrice } from '../lib/marketPrice';
import { formatUSD } from '../lib/format';
import { labelCondition, t, type Lang } from '../lib/i18n';

interface WishlistModalProps {
  initialSet: LegoSet | null;
  existingSets: LegoSet[];
  lang: Lang;
  onClose: () => void;
  onSave: (input: LegoSetInput) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onOpenSettings: () => void;
}

export function WishlistModal({
  initialSet,
  existingSets,
  lang,
  onClose,
  onSave,
  onDelete,
  onOpenSettings,
}: WishlistModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [setNumber, setSetNumber] = useState(initialSet?.set_number ?? '');
  const [name, setName] = useState(initialSet?.name ?? '');
  const [theme, setTheme] = useState(initialSet?.theme ?? 'Modular Buildings');
  const [releaseYear, setReleaseYear] = useState(
    initialSet?.release_year != null ? String(initialSet.release_year) : ''
  );
  const [pieces, setPieces] = useState(
    initialSet?.pieces != null ? String(initialSet.pieces) : ''
  );
  const [imageUrl, setImageUrl] = useState(initialSet?.image_url ?? '');
  const [retailPrice, setRetailPrice] = useState(
    initialSet?.retail_price != null ? String(initialSet.retail_price) : ''
  );
  const [marketPriceNew, setMarketPriceNew] = useState(
    initialSet?.market_price_new != null
      ? String(initialSet.market_price_new)
      : initialSet?.market_price != null
      ? String(initialSet.market_price)
      : ''
  );
  const [marketPriceUsed, setMarketPriceUsed] = useState(
    initialSet?.market_price_used != null ? String(initialSet.market_price_used) : ''
  );
  const [priceSource, setPriceSource] = useState(initialSet?.price_source ?? '');
  const [isWatched, setIsWatched] = useState<boolean>(initialSet?.is_watched ?? true);
  const [notes, setNotes] = useState(initialSet?.notes ?? '');

  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{
    type: 'error' | 'info' | 'success';
    text: string;
  } | null>(null);
  const [fetchingPrice, setFetchingPrice] = useState(false);
  const [priceFetchMsg, setPriceFetchMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const marketLinks = setNumber.trim() ? getMarketPriceLinks(setNumber, name) : [];

  const matchingExisting = useMemo(() => {
    if (initialSet || !setNumber.trim()) return [];
    const targetBase = normalizeSetNumber(setNumber).base;
    if (!targetBase) return [];
    return existingSets.filter((s) => normalizeSetNumber(s.set_number).base === targetBase);
  }, [initialSet, setNumber, existingSets]);

  const ownedMatches = matchingExisting.filter((s) => isActiveOwnedCondition(s.condition));
  const wishlistMatches = matchingExisting.filter((s) => s.condition === 'Wishlist');

  async function handleAutoFill() {
    if (!setNumber.trim()) {
      setLookupMsg({ type: 'error', text: 'Enter a LEGO set number first (e.g., 10182).' });
      return;
    }
    setLookingUp(true);
    setLookupMsg(null);
    try {
      const info = await lookupSetOnRebrickable(setNumber);
      setSetNumber(info.set_number);
      if (info.name) setName(info.name);
      if (info.theme) setTheme(info.theme);
      if (info.release_year) setReleaseYear(String(info.release_year));
      if (info.pieces) setPieces(String(info.pieces));
      if (info.image_url) setImageUrl(info.image_url);
      if (info.retail_price_usd != null && (!initialSet || !retailPrice.trim())) {
        setRetailPrice(String(info.retail_price_usd));
      }
      setLookupMsg({
        type: 'success',
        text: `Loaded "${info.name}" (${info.release_year ?? '?'} · ${info.pieces ?? '?'} pcs${
          info.retail_price_usd != null ? ` · MSRP $${info.retail_price_usd.toFixed(2)}` : ''
        })`,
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!setNumber.trim() || !name.trim()) return;
    setSaving(true);
    const parsedNew = marketPriceNew.trim() !== '' ? Number(marketPriceNew) : null;
    const parsedUsed = marketPriceUsed.trim() !== '' ? Number(marketPriceUsed) : null;
    const effMarket = parsedNew ?? parsedUsed;
    const marketChanged =
      parsedNew !== initialSet?.market_price_new ||
      parsedUsed !== initialSet?.market_price_used;

    try {
      await onSave({
        ...(initialSet ? { id: initialSet.id } : {}),
        set_number: setNumber.trim(),
        name: name.trim(),
        theme: theme.trim() || 'Other',
        category: 'Purchase',
        release_year: releaseYear.trim() ? Number(releaseYear) : null,
        pieces: pieces.trim() ? Number(pieces) : null,
        image_url: imageUrl.trim(),
        purchase_date: null,
        purchase_price: 0,
        retail_price: retailPrice.trim() ? Number(retailPrice) : null,
        market_price: effMarket,
        market_price_new: parsedNew,
        market_price_used: parsedUsed,
        market_price_updated_at:
          effMarket != null
            ? marketChanged
              ? today
              : initialSet?.market_price_updated_at ?? today
            : null,
        price_source: effMarket != null ? priceSource || 'Manual' : '',
        is_watched: isWatched,
        sold_price: null,
        sold_date: null,
        store: initialSet?.store || 'Wishlist',
        quantity: 1,
        condition: 'Wishlist',
        location: '',
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Sticky Top Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-100 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 fill-rose-500" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {initialSet
                  ? `${t('wishlistModalEditTitle', lang)} #${initialSet.set_number}`
                  : t('wishlistModalAddTitle', lang)}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {t('wishlistModalSub', lang)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              form="wishlist-set-form"
              disabled={saving}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs disabled:opacity-60"
            >
              {saving ? t('saving', lang) : t('save', lang)}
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
          id="wishlist-set-form"
          onSubmit={handleSubmit}
          className="overflow-y-auto p-4 sm:p-5 space-y-4 flex-1"
        >
          {/* Set Number + Auto-Fill */}
          <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-3.5 space-y-2.5">
            <label className="block text-xs font-semibold text-rose-950">
              {t('setNumberLabel', lang)}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={setNumber}
                onChange={(e) => setSetNumber(e.target.value)}
                placeholder="e.g., 10182 or 10185"
                className="flex-1 px-3 py-2 bg-white border border-rose-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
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

            {ownedMatches.length > 0 && (
              <div className="bg-amber-100/90 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{t('alreadyOwnedWarn', lang)}</span>
                </div>
                <ul className="space-y-0.5 pl-5 list-disc text-[11px] text-amber-900">
                  {ownedMatches.map((ex) => (
                    <li key={ex.id}>
                      <strong>{ex.name}</strong> · {labelCondition(ex.condition, lang)} · ×
                      {ex.quantity}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {wishlistMatches.length > 0 && (
              <div className="bg-rose-100 border border-rose-300 rounded-xl p-2.5 text-xs text-rose-900 font-medium">
                {t('alreadyWishlistWarn', lang)}
              </div>
            )}
          </div>

          {/* Preview Thumbnail + Core Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {imageUrl && (
              <div className="sm:col-span-2 flex items-center gap-3 bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
                <img
                  src={imageUrl}
                  alt={name}
                  className="w-16 h-16 object-contain rounded-lg bg-white p-1 border border-slate-100 shrink-0"
                />
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-slate-900 truncate">{name || `#${setNumber}`}</div>
                  <div className="text-slate-500 mt-0.5">
                    {theme} {releaseYear ? `· ${releaseYear}` : ''}{' '}
                    {pieces ? `· ${pieces} pcs` : ''}
                  </div>
                </div>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t('setNameLabel', lang)}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Café Corner"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t('theme', lang)}
              </label>
              <input
                list="wishlist-lego-themes"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <datalist id="wishlist-lego-themes">
                {THEME_PRESETS.map((th) => (
                  <option key={th} value={th} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('piecesLabel', lang)}
                </label>
                <input
                  type="number"
                  min="1"
                  value={pieces}
                  onChange={(e) => setPieces(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('yearLabel', lang)}
                </label>
                <input
                  type="number"
                  min="1958"
                  max="2035"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          </div>

          {/* Live Market Price Lookup (New & Used USD) */}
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
                      <Loader2 className="w-3 h-3 animate-spin text-[#FFD500]" />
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
                    key={link.label}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    {link.label.split(' ')[0]}
                    <ExternalLink className="w-2.5 h-2.5" />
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
                  placeholder="Sealed USD"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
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
                  placeholder="Used / Built USD"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('msrpLabel', lang)}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={retailPrice}
                  onChange={(e) => setRetailPrice(e.target.value)}
                  placeholder="Original MSRP"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isWatched}
                onChange={(e) => setIsWatched(e.target.checked)}
                className="mt-0.5 rounded border-amber-300 text-amber-500"
              />
              <div className="text-xs">
                <span className="font-semibold text-amber-950 inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  {t('watchLabel', lang)}
                </span>
                <p className="text-[11px] text-amber-800/90 mt-0.5">{t('watchHint', lang)}</p>
              </div>
            </label>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t('notesLabel', lang)}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                lang === 'zh'
                  ? '例如：已绝版老街景，想找带盒带说明书的二手成色…'
                  : 'e.g., Retired grail — looking for a complete used copy with instructions...'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </form>

        {/* Sticky Bottom Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-white shrink-0 flex items-center justify-between gap-2 pb-safe">
          <div>
            {initialSet && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onDelete(initialSet.id);
                        onClose();
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('delete', lang)}</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              {t('cancel', lang)}
            </button>
            <button
              type="submit"
              form="wishlist-set-form"
              disabled={saving}
              className="px-4 sm:px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-xs disabled:opacity-60"
            >
              {saving
                ? t('saving', lang)
                : initialSet
                ? t('saveChanges', lang)
                : t('addWishlist', lang)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
