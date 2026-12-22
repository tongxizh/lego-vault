import { useState } from 'react';
import { ExternalLink, Pencil, Star, Trash2 } from 'lucide-react';
import { getEffectiveMarketPrice, type LegoSet } from '../types';
import {
  calcRoi,
  formatInt,
  formatUSD,
  getCategoryBadgeClass,
  getConditionBadgeClass,
} from '../lib/format';
import { getMarketPriceLinks } from '../lib/marketLinks';
import { labelCategory, labelCondition, t, type Lang } from '../lib/i18n';

interface SetTableProps {
  sets: LegoSet[];
  lang: Lang;
  onEdit: (set: LegoSet) => void;
  onDelete: (id: string) => Promise<void>;
  onToggleWatch: (set: LegoSet) => Promise<void>;
}

export function SetTable({ sets, lang, onEdit, onDelete, onToggleWatch }: SetTableProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  return (
    <>
      {/* Mobile Compact List View (6-8 sets visible per phone screen!) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
        {sets.map((set) => {
          const roi = calcRoi(set);
          const effMarket = getEffectiveMarketPrice(set);
          const isFree = set.purchase_price === 0 || (set.category && set.category !== 'Purchase');
          return (
            <div
              key={set.id}
              onClick={() => onEdit(set)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onEdit(set);
              }}
              className="flex items-center gap-3 p-3 active:bg-slate-50 cursor-pointer"
            >
              {/* Small square thumbnail */}
              <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-slate-200/60">
                {set.image_url ? (
                  <img
                    src={set.image_url}
                    alt={set.name}
                    loading="lazy"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <span className="font-mono text-[10px] font-bold text-slate-500">
                    {set.set_number}
                  </span>
                )}
              </div>

              {/* Middle info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    #{set.set_number}
                  </span>
                  {set.is_watched && <Star className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />}
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-full border truncate ${getConditionBadgeClass(
                      set.condition
                    )}`}
                  >
                    {labelCondition(set.condition, lang)}
                  </span>
                  {set.quantity > 1 && (
                    <span className="text-[10px] font-bold px-1.5 rounded bg-amber-100 text-amber-800">
                      ×{set.quantity}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                  {set.name}
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {set.store} · {set.purchase_date || t('dateUnknown', lang)}
                </div>
              </div>

              {/* Right price & ROI */}
              <div className="text-right shrink-0">
                <div className="text-xs font-bold text-slate-900">
                  {isFree && set.purchase_price === 0
                    ? t('freeZero', lang)
                    : formatUSD(set.purchase_price * set.quantity)}
                </div>
                {roi ? (
                  <div
                    className={`text-[10px] font-semibold mt-0.5 ${
                      roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {roi.pct != null
                      ? `${roi.diff >= 0 ? '+' : ''}${roi.pct.toFixed(0)}%`
                      : `+${formatUSD(roi.diff)}`}
                  </div>
                ) : effMarket.price != null ? (
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {formatUSD(effMarket.price * set.quantity)}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-300 mt-0.5">—</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Full Data Table View */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Set</th>
              <th className="py-3 px-3">Theme</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">Store / Date</th>
              <th className="py-3 px-3 text-right">Pieces</th>
              <th className="py-3 px-3 text-right">Paid (USD)</th>
              <th className="py-3 px-3 text-right">Market / Sold</th>
              <th className="py-3 px-3 text-right">ROI</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sets.map((set) => {
              const roi = calcRoi(set);
              const effMarket = getEffectiveMarketPrice(set);
              const links = getMarketPriceLinks(set.set_number, set.name);
              const bricklink = links[0];
              const brickeconomy = links[1];

              return (
                <tr key={set.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                        {set.image_url ? (
                          <img
                            src={set.image_url}
                            alt={set.name}
                            className="w-full h-full object-contain p-0.5"
                          />
                        ) : (
                          <span className="font-mono text-[10px] font-bold text-slate-500">
                            {set.set_number}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate max-w-[220px]">
                          {set.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span>#{set.set_number}</span>
                          {set.quantity > 1 && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-sans font-semibold">
                              ×{set.quantity}
                            </span>
                          )}
                          {((set.category && set.category !== 'Purchase') ||
                            set.purchase_price === 0) && (
                            <span
                              className={`px-1.5 py-0.2 rounded-full border font-sans text-[10px] font-semibold ${getCategoryBadgeClass(
                                set.category !== 'Purchase' ? set.category : 'GWP'
                              )}`}
                            >
                              {labelCategory(
                                set.category !== 'Purchase' ? set.category : 'GWP',
                                lang
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{set.theme}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getConditionBadgeClass(
                        set.condition
                      )}`}
                    >
                      {labelCondition(set.condition, lang)}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-medium text-slate-800">{set.store}</div>
                    <div className="text-[11px] text-slate-400">
                      {set.purchase_date || t('dateUnknown', lang)}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">
                    {formatInt(set.pieces)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                    {formatUSD(set.purchase_price * set.quantity)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                    {set.condition === 'Sold' ? (
                      <span className="text-indigo-700">
                        {set.sold_price != null ? formatUSD(set.sold_price * set.quantity) : '—'}
                      </span>
                    ) : effMarket.price != null ? (
                      <div>
                        <span>{formatUSD(effMarket.price * set.quantity)}</span>
                        <span className="ml-1 text-[10px] font-medium text-slate-400">
                          {effMarket.basis}
                        </span>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap font-semibold">
                    {roi ? (
                      <span className={roi.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                        {roi.pct != null
                          ? `${roi.diff >= 0 ? '+' : ''}${roi.pct.toFixed(1)}%`
                          : `+${formatUSD(roi.diff)} Free`}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onToggleWatch(set)}
                        className={`p-1.5 rounded-md ${
                          set.is_watched
                            ? 'text-amber-500 hover:bg-amber-50'
                            : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100'
                        }`}
                        title={t('watchLabel', lang)}
                      >
                        <Star className={`w-3.5 h-3.5 ${set.is_watched ? 'fill-amber-400' : ''}`} />
                      </button>
                      <a
                        href={bricklink.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                        title="BrickLink Price Guide"
                      >
                        BL <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={brickeconomy.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                        title="BrickEconomy Valuation"
                      >
                        BE <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onEdit(set)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        title="Edit set"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmId === set.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDelete(set.id);
                            setConfirmId(null);
                          }}
                          className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(set.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete set"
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
  );
}
