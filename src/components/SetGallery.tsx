import { useState } from 'react';
import { Gift, Star } from 'lucide-react';
import { getEffectiveMarketPrice, type LegoSet } from '../types';
import {
  calcRoi,
  formatUSD,
  getCategoryBadgeClass,
  getConditionBadgeClass,
} from '../lib/format';
import { labelCategory, labelCondition, t, type Lang } from '../lib/i18n';

interface SetGalleryProps {
  sets: LegoSet[];
  lang: Lang;
  onEdit: (set: LegoSet) => void;
  onToggleWatch: (set: LegoSet) => Promise<void>;
}

function GalleryTile({
  set,
  lang,
  onEdit,
  onToggleWatch,
}: {
  set: LegoSet;
  lang: Lang;
  onEdit: (s: LegoSet) => void;
  onToggleWatch: (s: LegoSet) => Promise<void>;
}) {
  const [imgError, setImgError] = useState(false);
  const effMarket = getEffectiveMarketPrice(set);
  const roi = calcRoi(set);
  const isFree = set.purchase_price === 0 || (set.category && set.category !== 'Purchase');

  return (
    <button
      type="button"
      onClick={() => onEdit(set)}
      className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md active:scale-[0.99] transition-all overflow-hidden text-left flex flex-col"
    >
      {/* Uniform Fixed-Height Box Art Showcase (prevents tall portrait sets from stretching row height) */}
      <div className="relative h-36 sm:h-40 w-full bg-slate-100/80 flex items-center justify-center p-3 border-b border-slate-100 overflow-hidden shrink-0">
        {set.image_url && !imgError ? (
          <img
            src={set.image_url}
            alt={set.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="max-h-full max-w-full object-contain drop-shadow-xs"
          />
        ) : (
          <div className="px-2.5 py-1.5 rounded-lg bg-[#D01012]/10 border border-[#D01012]/20 font-mono font-bold text-[#D01012] text-xs">
            #{set.set_number}
          </div>
        )}

        <span className="absolute top-2 left-2 bg-slate-900/85 text-white text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full">
          #{set.set_number}
        </span>

        <span
          className={`absolute top-2 right-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border max-w-[55%] truncate ${getConditionBadgeClass(
            set.condition
          )}`}
        >
          {labelCondition(set.condition, lang)}
        </span>

        {(set.quantity > 1 || isFree) && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1">
            {set.quantity > 1 && (
              <span className="bg-[#FFD500] text-slate-900 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                ×{set.quantity}
              </span>
            )}
            {isFree && (
              <span
                className={`inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${getCategoryBadgeClass(
                  set.category !== 'Purchase' ? set.category : 'GWP'
                )}`}
              >
                <Gift className="w-2.5 h-2.5" />
                {labelCategory(set.category !== 'Purchase' ? set.category : 'GWP', lang)}
              </span>
            )}
          </div>
        )}

        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            void onToggleWatch(set);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation();
              void onToggleWatch(set);
            }
          }}
          className={`absolute bottom-2 right-2 p-1 rounded-full bg-white/90 border border-slate-200/80 shadow-xs transition-colors ${
            set.is_watched ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'
          }`}
          title={t('watchLabel', lang)}
        >
          <Star className={`w-3.5 h-3.5 ${set.is_watched ? 'fill-amber-400' : ''}`} />
        </span>
      </div>

      {/* Compact Caption */}
      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
            {set.name}
          </h3>
          <p className="text-[10px] text-slate-400 truncate mt-0.5">
            {set.theme}
            {set.release_year ? ` · ${set.release_year}` : ''}
            {set.pieces ? ` · ${set.pieces.toLocaleString()} pcs` : ''}
          </p>
        </div>

        {(set.market_price_new != null || set.market_price_used != null) &&
          set.condition !== 'Sold' && (
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 bg-slate-50 rounded-md px-1.5 py-0.5">
              <span>N: {formatUSD(set.market_price_new)}</span>
              <span>U: {formatUSD(set.market_price_used)}</span>
            </div>
          )}

        <div className="flex items-baseline justify-between gap-1 pt-1 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-900">
            {set.purchase_price === 0 ? t('freeZero', lang) : formatUSD(set.purchase_price)}
          </span>
          {roi ? (
            <span
              className={`text-[10px] font-semibold truncate ${
                roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {roi.pct != null
                ? `${roi.diff >= 0 ? '+' : ''}${roi.pct.toFixed(0)}%`
                : `+${formatUSD(roi.diff)}`}
            </span>
          ) : effMarket.price != null ? (
            <span className="text-[10px] text-slate-500">{formatUSD(effMarket.price)}</span>
          ) : null}
        </div>
      </div>
    </button>
  );
}

export function SetGallery({ sets, lang, onEdit, onToggleWatch }: SetGalleryProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5">
      {sets.map((set) => (
        <GalleryTile
          key={set.id}
          set={set}
          lang={lang}
          onEdit={onEdit}
          onToggleWatch={onToggleWatch}
        />
      ))}
    </div>
  );
}
