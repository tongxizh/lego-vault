import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ExternalLink,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react';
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

type TableSortCol =
  | 'set'
  | 'theme'
  | 'year'
  | 'status'
  | 'date'
  | 'pieces'
  | 'paid'
  | 'market_new'
  | 'market_used'
  | 'roi';

interface SetTableProps {
  sets: LegoSet[];
  lang: Lang;
  externalSortKey?: string;
  onEdit: (set: LegoSet) => void;
  onDelete: (id: string) => Promise<void>;
  onToggleWatch: (set: LegoSet) => Promise<void>;
}

export function SetTable({
  sets,
  lang,
  externalSortKey,
  onEdit,
  onDelete,
  onToggleWatch,
}: SetTableProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [tableSort, setTableSort] = useState<{ col: TableSortCol; dir: 'asc' | 'desc' } | null>(
    null
  );

  // Reset local header sort whenever the user explicitly picks a new option from the top Sort dropdown
  useEffect(() => {
    setTableSort(null);
  }, [externalSortKey]);

  function toggleHeaderSort(col: TableSortCol) {
    setTableSort((prev) => {
      if (prev && prev.col === col) {
        return { col, dir: prev.dir === 'desc' ? 'asc' : 'desc' };
      }
      // Text columns default ascending; numeric/date columns default descending
      const defaultDir: 'asc' | 'desc' =
        col === 'set' || col === 'theme' || col === 'status' ? 'asc' : 'desc';
      return { col, dir: defaultDir };
    });
  }

  const displayedSets = useMemo(() => {
    if (!tableSort) return sets;
    const { col, dir } = tableSort;
    const mult = dir === 'asc' ? 1 : -1;

    const numCmp = (a: number | null | undefined, b: number | null | undefined) => {
      if (a == null && b == null) return 0;
      if (a == null) return 1; // Always push missing/null values to bottom
      if (b == null) return -1;
      return (a - b) * mult;
    };

    return [...sets].sort((a, b) => {
      switch (col) {
        case 'set':
          return (
            a.set_number.localeCompare(b.set_number, undefined, { numeric: true }) * mult
          );
        case 'theme':
          return a.theme.localeCompare(b.theme) * mult;
        case 'year':
          return numCmp(a.release_year, b.release_year);
        case 'status':
          return a.condition.localeCompare(b.condition) * mult;
        case 'date': {
          const dA = a.purchase_date || '';
          const dB = b.purchase_date || '';
          if (!dA && !dB) return 0;
          if (!dA) return 1;
          if (!dB) return -1;
          return dA.localeCompare(dB) * mult;
        }
        case 'pieces':
          return numCmp(a.pieces, b.pieces);
        case 'paid':
          return numCmp(a.purchase_price * a.quantity, b.purchase_price * b.quantity);
        case 'market_new':
          return numCmp(
            a.market_price_new != null ? a.market_price_new * a.quantity : null,
            b.market_price_new != null ? b.market_price_new * b.quantity : null
          );
        case 'market_used':
          return numCmp(
            a.market_price_used != null ? a.market_price_used * a.quantity : null,
            b.market_price_used != null ? b.market_price_used * b.quantity : null
          );
        case 'roi': {
          const rA = calcRoi(a);
          const rB = calcRoi(b);
          const vA = rA ? (rA.pct ?? (rA.isFree ? 9999 : null)) : null;
          const vB = rB ? (rB.pct ?? (rB.isFree ? 9999 : null)) : null;
          return numCmp(vA, vB);
        }
        default:
          return 0;
      }
    });
  }, [sets, tableSort]);

  function SortHeader({
    col,
    label,
    align = 'left',
  }: {
    col: TableSortCol;
    label: string;
    align?: 'left' | 'right';
  }) {
    const active = tableSort?.col === col;
    return (
      <button
        type="button"
        onClick={() => toggleHeaderSort(col)}
        className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[11px] hover:text-slate-900 transition-colors cursor-pointer ${
          active ? 'text-[#D01012]' : 'text-slate-500'
        } ${align === 'right' ? 'justify-end ml-auto' : ''}`}
      >
        <span>{label}</span>
        {active ? (
          tableSort.dir === 'asc' ? (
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
    <>
      {/* Mobile Compact List View (6-8 sets visible per phone screen!) */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
        {displayedSets.map((set) => {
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
                  {set.is_watched && (
                    <Star className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />
                  )}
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
                  {set.theme}
                  {set.release_year ? ` · ${set.release_year}` : ''} · {set.store}
                </div>
                {(set.market_price_new != null || set.market_price_used != null) &&
                  set.condition !== 'Sold' && (
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {lang === 'zh' ? '未拆' : 'New'}: {formatUSD(set.market_price_new)} ·{' '}
                      {lang === 'zh' ? '二手' : 'Used'}: {formatUSD(set.market_price_used)}
                    </div>
                  )}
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

      {/* Desktop Full Data Table View (with Sortable Headers + Year + Separate New & Built/Used columns) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-3 px-4">
                  <SortHeader col="set" label={lang === 'zh' ? '套装' : 'Set'} />
                </th>
                <th className="py-3 px-3">
                  <SortHeader col="theme" label={lang === 'zh' ? '系列' : 'Theme'} />
                </th>
                <th className="py-3 px-2.5 text-center">
                  <SortHeader col="year" label={lang === 'zh' ? '年份' : 'Year'} />
                </th>
                <th className="py-3 px-3">
                  <SortHeader col="status" label={lang === 'zh' ? '状态' : 'Status'} />
                </th>
                <th className="py-3 px-3">
                  <SortHeader col="date" label={lang === 'zh' ? '渠道 / 日期' : 'Store / Date'} />
                </th>
                <th className="py-3 px-2.5 text-right">
                  <SortHeader
                    col="pieces"
                    label={lang === 'zh' ? '零件数' : 'Pieces'}
                    align="right"
                  />
                </th>
                <th className="py-3 px-2.5 text-right">
                  <SortHeader col="paid" label={lang === 'zh' ? '实付' : 'Paid'} align="right" />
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
                <th className="py-3 px-2.5 text-right">
                  <SortHeader col="roi" label="ROI" align="right" />
                </th>
                <th className="py-3 px-4 text-right uppercase tracking-wider text-[11px] font-semibold">
                  {lang === 'zh' ? '操作' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedSets.map((set) => {
                const roi = calcRoi(set);
                const links = getMarketPriceLinks(set.set_number, set.name);
                const bricklink = links[0];
                const brickeconomy = links[1];
                const prefersNew =
                  set.condition === 'Sealed (MISB)' || set.condition === 'Wishlist';

                return (
                  <tr key={set.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div
                        onClick={() => onEdit(set)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') onEdit(set);
                        }}
                        className="flex items-center gap-3 cursor-pointer group"
                        title={
                          lang === 'zh'
                            ? '点击查看或编辑套装详情'
                            : 'Click to view or edit set details'
                        }
                      >
                        <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                          {set.image_url ? (
                            <img
                              src={set.image_url}
                              alt={set.name}
                              className="w-full h-full object-contain p-0.5 group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <span className="font-mono text-[10px] font-bold text-slate-500">
                              {set.set_number}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 group-hover:text-[#D01012] transition-colors truncate max-w-[200px]">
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
                    <td className="py-3 px-2.5 text-center font-mono text-slate-600 whitespace-nowrap">
                      {set.release_year ?? '—'}
                    </td>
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
                    <td className="py-3 px-2.5 text-right font-mono text-slate-600">
                      {formatInt(set.pieces)}
                    </td>
                    <td className="py-3 px-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {set.purchase_price === 0
                        ? t('freeZero', lang)
                        : formatUSD(set.purchase_price * set.quantity)}
                    </td>
                    {/* Separate New / Sealed Market Value column */}
                    <td
                      className={`py-3 px-2.5 text-right whitespace-nowrap ${
                        prefersNew && set.condition !== 'Sold'
                          ? 'font-bold text-slate-900'
                          : 'font-medium text-slate-400'
                      }`}
                    >
                      {set.market_price_new != null
                        ? formatUSD(set.market_price_new * set.quantity)
                        : '—'}
                    </td>
                    {/* Separate Used / Built Market Value column (or Sold Price if Sold) */}
                    <td
                      className={`py-3 px-2.5 text-right whitespace-nowrap ${
                        set.condition === 'Sold'
                          ? 'font-bold text-indigo-700'
                          : !prefersNew
                          ? 'font-bold text-slate-900'
                          : 'font-medium text-slate-400'
                      }`}
                    >
                      {set.condition === 'Sold'
                        ? set.sold_price != null
                          ? `${formatUSD(set.sold_price * set.quantity)}`
                          : '—'
                        : set.market_price_used != null
                        ? formatUSD(set.market_price_used * set.quantity)
                        : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right whitespace-nowrap font-semibold">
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
                          <Star
                            className={`w-3.5 h-3.5 ${set.is_watched ? 'fill-amber-400' : ''}`}
                          />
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
