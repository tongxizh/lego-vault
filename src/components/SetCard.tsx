import { useState } from 'react';
import {
  Calendar,
  ExternalLink,
  Gift,
  MapPin,
  Pencil,
  Star,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { getEffectiveMarketPrice, type LegoSet } from '../types';
import {
  calcCentsPerPiece,
  calcRoi,
  formatInt,
  formatUSD,
  getCategoryBadgeClass,
  getConditionBadgeClass,
} from '../lib/format';
import { getMarketPriceLinks } from '../lib/marketLinks';
import { labelCategory, labelCondition, labelStore, t, type Lang } from '../lib/i18n';

interface SetCardProps {
  set: LegoSet;
  lang: Lang;
  onEdit: (set: LegoSet) => void;
  onDelete: (id: string) => Promise<void>;
  onToggleWatch: (set: LegoSet) => Promise<void>;
  onQuickPriceUpdate: (set: LegoSet, newMarketPrice: number) => Promise<void>;
}

export function SetCard({
  set,
  lang,
  onEdit,
  onDelete,
  onToggleWatch,
  onQuickPriceUpdate,
}: SetCardProps) {
  const effectiveMarket = getEffectiveMarketPrice(set);
  const [imgError, setImgError] = useState(false);
  const [showPriceMenu, setShowPriceMenu] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [priceDraft, setPriceDraft] = useState(
    effectiveMarket.price != null ? String(effectiveMarket.price) : ''
  );
  const [savingPrice, setSavingPrice] = useState(false);

  const roi = calcRoi(set);
  const cpp = calcCentsPerPiece(set);
  const marketLinks = getMarketPriceLinks(set.set_number, set.name);

  async function handleSaveQuickPrice(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(priceDraft);
    if (Number.isNaN(num) || num < 0) return;
    setSavingPrice(true);
    try {
      await onQuickPriceUpdate(set, num);
      setEditingPrice(false);
    } finally {
      setSavingPrice(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow flex flex-col overflow-hidden">
      {/* Top Thumbnail + Badges (click image to open full set details) */}
      <div
        onClick={() => onEdit(set)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onEdit(set);
        }}
        title={lang === 'zh' ? '点击查看或编辑套装详情' : 'Click to view or edit set details'}
        className="relative h-44 bg-slate-100/80 flex items-center justify-center p-4 border-b border-slate-100 cursor-pointer group/img"
      >
        {set.image_url && !imgError ? (
          <img
            src={set.image_url}
            alt={set.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="max-h-full max-w-full object-contain drop-shadow-xs group-hover/img:scale-[1.03] transition-transform"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400">
            <div className="w-16 h-10 rounded-lg bg-[#D01012]/10 border border-[#D01012]/20 flex items-center justify-center font-mono font-bold text-[#D01012] text-sm">
              #{set.set_number || 'LEGO'}
            </div>
            <span className="text-[11px] mt-1.5">{t('noBoxImage', lang)}</span>
          </div>
        )}

        {/* Set Number Pill */}
        <span className="absolute top-3 left-3 bg-slate-900/85 text-white text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full">
          #{set.set_number}
        </span>

        {/* Quantity & Category Badges */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
          {set.quantity > 1 && (
            <span className="bg-[#FFD500] text-slate-900 text-xs font-bold px-2 py-0.5 rounded-full shadow-xs">
              ×{set.quantity}
            </span>
          )}
          {((set.category && set.category !== 'Purchase') || set.purchase_price === 0) && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border shadow-xs ${getCategoryBadgeClass(
                set.category !== 'Purchase' ? set.category : 'GWP'
              )}`}
            >
              <Gift className="w-3 h-3" />
              {labelCategory(set.category !== 'Purchase' ? set.category : 'GWP', lang)}
            </span>
          )}
        </div>

        {/* Condition Badge */}
        <span
          className={`absolute top-3 right-3 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${getConditionBadgeClass(
            set.condition
          )}`}
        >
          {labelCondition(set.condition, lang)}
        </span>
      </div>

      {/* Main Details */}
      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <h3
              onClick={() => onEdit(set)}
              className="font-semibold text-slate-900 leading-snug line-clamp-2 cursor-pointer hover:text-[#D01012] transition-colors"
            >
              {set.name}
            </h3>
            <div className="flex items-center gap-0.5 shrink-0">
              {confirmDelete ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      try {
                        await onDelete(set.id);
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700"
                  >
                    {deleting ? '...' : t('delete', lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-800"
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
                    aria-label={t('watchLabel', lang)}
                  >
                    <Star className={`w-4 h-4 ${set.is_watched ? 'fill-amber-400' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(set)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    title="Edit set"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete set"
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
            {cpp != null && <span className="text-slate-400">({cpp.toFixed(1)}¢/pc)</span>}
          </p>
        </div>

        {/* Purchase Ledger Row */}
        <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">{t('paid', lang)}</span>
            <span className="font-bold text-slate-900 text-sm">
              {set.purchase_price === 0 ? t('freeZero', lang) : formatUSD(set.purchase_price)}
            </span>
            {set.quantity > 1 && (
              <span className="text-[11px] text-slate-500 block">
                Total {formatUSD(set.purchase_price * set.quantity)}
              </span>
            )}
          </div>
          <div className="text-right">
            <span className="text-slate-400 block text-[11px]">
              {set.condition === 'Sold'
                ? t('soldFor', lang)
                : effectiveMarket.basis === 'New'
                ? t('marketNew', lang)
                : effectiveMarket.basis === 'Used'
                ? t('marketUsed', lang)
                : t('marketEst', lang)}
            </span>
            {set.condition === 'Sold' ? (
              <div className="inline-flex flex-col items-end">
                <span className="font-bold text-indigo-700 text-sm">
                  {set.sold_price != null ? formatUSD(set.sold_price) : '—'}
                </span>
                {roi && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                      roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {roi.diff >= 0 ? '+' : ''}
                    {formatUSD(roi.diff)}
                    {roi.pct != null
                      ? ` (${roi.diff >= 0 ? '+' : ''}${roi.pct.toFixed(1)}%)`
                      : ' (Free)'}
                  </span>
                )}
              </div>
            ) : editingPrice ? (
              <form onSubmit={handleSaveQuickPrice} className="flex items-center justify-end gap-1 mt-0.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  className="w-20 px-1.5 py-0.5 text-xs border border-slate-300 rounded bg-white text-right"
                  placeholder="USD"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={savingPrice}
                  className="px-1.5 py-0.5 text-[11px] font-semibold bg-slate-900 text-white rounded"
                >
                  {t('save', lang)}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPriceDraft(
                    effectiveMarket.price != null ? String(effectiveMarket.price) : ''
                  );
                  setEditingPrice(true);
                }}
                className="group inline-flex flex-col items-end"
                title={
                  set.market_price_new != null || set.market_price_used != null
                    ? `New: ${formatUSD(set.market_price_new)} | Used: ${formatUSD(
                        set.market_price_used
                      )} (click to quick-update)`
                    : 'Click to quick-update market price'
                }
              >
                <span className="font-bold text-slate-900 text-sm group-hover:text-[#D01012] transition-colors">
                  {effectiveMarket.price != null
                    ? formatUSD(effectiveMarket.price)
                    : t('addPrice', lang)}
                </span>
                {roi && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                      roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {roi.diff >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {roi.pct != null ? (
                      <>
                        {roi.diff >= 0 ? '+' : ''}
                        {roi.pct.toFixed(1)}%
                      </>
                    ) : (
                      <>+{formatUSD(roi.diff)} (Free)</>
                    )}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Dual New / Used Market Breakdown Strip (when both prices exist or set is watched) */}
        {set.condition !== 'Sold' &&
          (set.market_price_new != null || set.market_price_used != null) && (
            <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50/80 border border-slate-100">
              <span
                className={
                  set.condition === 'Sealed (MISB)' || set.condition === 'Wishlist'
                    ? 'font-semibold text-slate-800'
                    : 'text-slate-500'
                }
              >
                {lang === 'zh' ? '全新未拆' : 'New'}:{' '}
                <strong className="font-semibold">{formatUSD(set.market_price_new)}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span
                className={
                  set.condition !== 'Sealed (MISB)' && set.condition !== 'Wishlist'
                    ? 'font-semibold text-slate-800'
                    : 'text-slate-500'
                }
              >
                {lang === 'zh' ? '二手已拼' : 'Built/Used'}:{' '}
                <strong className="font-semibold">{formatUSD(set.market_price_used)}</strong>
              </span>
            </div>
          )}

        {/* Store, Date & Location Metadata */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Store className="w-3.5 h-3.5 text-slate-400" />
            {labelStore(set.store, lang)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            {set.purchase_date || t('dateUnknown', lang)}
          </span>
          {set.location && (
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{set.location}</span>
            </span>
          )}
        </div>

        {set.notes && (
          <p className="text-xs text-slate-500 line-clamp-2 italic border-l-2 border-slate-200 pl-2">
            {set.notes}
          </p>
        )}

        {/* Footer: Check Market Price Links */}
        <div className="mt-auto pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowPriceMenu((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-[#D01012] py-1 transition-colors"
          >
            <span>
              {t('checkMarketPrice', lang)} ({set.set_number})
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {showPriceMenu && (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {marketLinks.map((link) => (
                <a
                  key={link.shortLabel}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors"
                >
                  <span>{link.shortLabel}</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
