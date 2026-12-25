import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  CONDITIONS,
  US_STORE_PRESETS,
  type LegoCategory,
  type LegoCondition,
  type LegoSet,
  type LegoSetInput,
} from '../types';
import {
  downloadCsvTemplate,
  extractTextFromPdf,
  parseCsvImport,
  parseOrderText,
  parseQuickBulkLines,
  type ParsedImportRow,
} from '../lib/orderParser';
import { lookupSetOnRebrickable } from '../lib/rebrickable';
import { labelCategory, labelCondition, labelStore, t, type Lang } from '../lib/i18n';

type ImportTab = 'order' | 'quick' | 'csv';

interface BatchImportModalProps {
  existingSets: LegoSet[];
  lang: Lang;
  onClose: () => void;
  onImport: (rows: LegoSetInput[]) => Promise<void>;
  onOpenSettings: () => void;
}

export function BatchImportModal({
  existingSets,
  lang,
  onClose,
  onImport,
  onOpenSettings,
}: BatchImportModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const existingSetNumbers = new Set(existingSets.map((s) => s.set_number.trim().toUpperCase()));

  const [tab, setTab] = useState<ImportTab>('order');
  const [defaultStore, setDefaultStore] = useState<string>('LEGO.com');
  const [defaultDate, setDefaultDate] = useState<string>(today);
  const [dateNotSure, setDateNotSure] = useState<boolean>(false);
  const [defaultCondition, setDefaultCondition] = useState<LegoCondition>('Sealed (MISB)');

  const [orderText, setOrderText] = useState('');
  const [quickText, setQuickText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);

  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{ done: number; total: number } | null>(null);
  const [importing, setImporting] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setStatusMsg(null);
    try {
      const text = await extractTextFromPdf(file);
      setOrderText(text);
      const { rows: parsed, detectedDate } = parseOrderText(
        text,
        dateNotSure ? null : defaultDate,
        defaultStore,
        defaultCondition
      );
      if (detectedDate) {
        setDefaultDate(detectedDate);
        setDateNotSure(false);
      }
      if (parsed.length === 0) {
        setStatusMsg({
          type: 'error',
          text: 'Could not auto-detect LEGO set items from this PDF. Try Ctrl+A copy-pasting the order page or use Quick List.',
        });
      } else {
        setRows(parsed);
        setStatusMsg({
          type: 'success',
          text: `Parsed ${parsed.length} set(s) from ${file.name}${
            detectedDate ? ` (detected order date: ${detectedDate})` : ''
          }. Review below and click Auto-Fill to fetch images & pieces!`,
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to read PDF file.',
      });
    } finally {
      setParsing(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  }

  function handleParseOrderText() {
    if (!orderText.trim()) {
      setStatusMsg({ type: 'error', text: 'Paste order text from LEGO.com (or upload a PDF) first.' });
      return;
    }
    const { rows: parsed, detectedDate } = parseOrderText(
      orderText,
      dateNotSure ? null : defaultDate,
      defaultStore,
      defaultCondition
    );
    if (detectedDate) {
      setDefaultDate(detectedDate);
      setDateNotSure(false);
    }
    if (parsed.length === 0) {
      setStatusMsg({
        type: 'error',
        text: 'No LEGO items found. Make sure your pasted text includes lines like "Item: 42172" (or try Quick List tab).',
      });
      return;
    }
    setRows(parsed);
    setStatusMsg({
      type: 'success',
      text: `Parsed ${parsed.length} set(s)${
        detectedDate ? ` (detected date: ${detectedDate})` : ''
      }. Review & click Auto-Fill All to fetch box art & pieces!`,
    });
  }

  function handleParseQuickList() {
    if (!quickText.trim()) {
      setStatusMsg({ type: 'error', text: 'Enter at least one LEGO set number (one per line).' });
      return;
    }
    const parsed = parseQuickBulkLines(
      quickText,
      dateNotSure ? null : defaultDate,
      defaultStore,
      defaultCondition
    );
    if (parsed.length === 0) {
      setStatusMsg({
        type: 'error',
        text: 'No valid 4–7 digit LEGO set numbers detected. Example: "75192, 740, Costco, Sealed" or just "42172".',
      });
      return;
    }
    setRows(parsed);
    setStatusMsg({
      type: 'success',
      text: `Parsed ${parsed.length} set(s). Click "Auto-Fill All" to fetch official names, images & piece counts!`,
    });
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    try {
      const text = await file.text();
      const parsed = parseCsvImport(
        text,
        dateNotSure ? null : defaultDate,
        defaultStore,
        defaultCondition
      );
      if (parsed.length === 0) {
        setStatusMsg({ type: 'error', text: 'CSV file had no data rows.' });
      } else {
        setRows(parsed);
        setStatusMsg({
          type: 'success',
          text: `Loaded ${parsed.length} row(s) from ${file.name}.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse CSV.',
      });
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  }

  async function enrichRowsList(sourceRows: ParsedImportRow[]): Promise<{
    nextRows: ParsedImportRow[];
    successCount: number;
    missingKey: boolean;
  }> {
    const targets = sourceRows.filter((r) => r._selected && !r._enriched);
    if (targets.length === 0) {
      return { nextRows: sourceRows, successCount: 0, missingKey: false };
    }

    setEnriching(true);
    setEnrichProgress({ done: 0, total: targets.length });

    let successCount = 0;
    let missingKey = false;
    const updated = [...sourceRows];

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const idx = updated.findIndex((r) => r._rowId === target._rowId);
      if (idx >= 0) {
        try {
          const info = await lookupSetOnRebrickable(target.set_number);
          updated[idx] = {
            ...updated[idx],
            set_number: info.set_number,
            name: info.name || updated[idx].name,
            theme: info.theme || updated[idx].theme,
            release_year: info.release_year ?? updated[idx].release_year,
            pieces: info.pieces ?? updated[idx].pieces,
            image_url: info.image_url || updated[idx].image_url,
            retail_price: updated[idx].retail_price ?? info.retail_price_usd ?? null,
            _enriched: true,
            _enrichError: undefined,
          };
          successCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Not found';
          if (msg === 'NO_API_KEY') {
            missingKey = true;
            break;
          }
          updated[idx] = {
            ...updated[idx],
            _enrichError: msg,
          };
        }
        setRows([...updated]);
      }
      setEnrichProgress({ done: i + 1, total: targets.length });
      if (i < targets.length - 1) {
        await new Promise((res) => setTimeout(res, 180));
      }
    }

    setEnriching(false);
    setEnrichProgress(null);
    return { nextRows: updated, successCount, missingKey };
  }

  async function handleAutoFillAll() {
    setStatusMsg(null);
    const targets = rows.filter((r) => r._selected && !r._enriched);
    if (targets.length === 0) return;

    const { successCount, missingKey } = await enrichRowsList(rows);
    if (missingKey) {
      setStatusMsg({
        type: 'info',
        text: 'Add your free Rebrickable API Key in Settings (or REBRICKABLE_API_KEY in Vercel) to enable Auto-Fill.',
      });
    } else {
      setStatusMsg({
        type: 'success',
        text: `Auto-Filled ${successCount} of ${targets.length} set(s) from Rebrickable!`,
      });
    }
  }

  function updateRow(rowId: string, patch: Partial<ParsedImportRow>) {
    setRows((prev) => prev.map((r) => (r._rowId === rowId ? { ...r, ...patch } : r)));
  }

  function removeRow(rowId: string) {
    setRows((prev) => prev.filter((r) => r._rowId !== rowId));
  }

  function applyDefaultDateToAll(newDate: string) {
    setDefaultDate(newDate);
    if (rows.length > 0) {
      setRows((prev) => prev.map((r) => ({ ...r, purchase_date: newDate || null })));
    }
  }

  function toggleDateNotSure(checked: boolean) {
    setDateNotSure(checked);
    if (rows.length > 0) {
      setRows((prev) =>
        prev.map((r) => ({ ...r, purchase_date: checked ? null : defaultDate || today }))
      );
    }
  }

  const selectedCount = rows.filter((r) => r._selected).length;

  async function handleConfirmImport() {
    const hasSelected = rows.some((r) => r._selected);
    if (!hasSelected) return;
    setImporting(true);
    setStatusMsg(null);
    try {
      // Automatically enrich any selected rows that haven't been Auto-Filled yet
      let finalRows = rows;
      const needsEnrich = rows.some((r) => r._selected && !r._enriched && !r.image_url);
      if (needsEnrich) {
        const res = await enrichRowsList(rows);
        finalRows = res.nextRows;
      }

      const selected = finalRows.filter((r) => r._selected);
      const cleanInputs: LegoSetInput[] = selected.map(
        ({ _rowId: _1, _selected: _2, _enriched: _3, _enrichError: _4, ...rest }) => rest
      );
      await onImport(cleanInputs);
      onClose();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Import failed.',
      });
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-4xl rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('batchImportTitle', lang)}</h2>
            <p className="text-xs text-slate-500">{t('batchImportSub', lang)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab('order');
                setStatusMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
                tab === 'order' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-[#D01012]" />
              <span>{t('tabOrder', lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('quick');
                setStatusMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
                tab === 'quick' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5 text-amber-600" />
              <span>{t('tabQuick', lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('csv');
                setStatusMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
                tab === 'csv' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('tabCsv', lang)}</span>
            </button>
          </div>

          {/* Shared Defaults Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('defaultStore', lang)}
              </label>
              <select
                value={defaultStore}
                onChange={(e) => setDefaultStore(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              >
                {US_STORE_PRESETS.map((st) => (
                  <option key={st} value={st}>
                    {labelStore(st, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  {t('defaultDate', lang)}
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dateNotSure}
                    onChange={(e) => toggleDateNotSure(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>{t('notSureDate', lang)}</span>
                </label>
              </div>
              <input
                type="date"
                disabled={dateNotSure}
                value={dateNotSure ? '' : defaultDate}
                onChange={(e) => applyDefaultDateToAll(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {t('defaultCondition', lang)}
              </label>
              <select
                value={defaultCondition}
                onChange={(e) => setDefaultCondition(e.target.value as LegoCondition)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              >
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {labelCondition(c, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tab 1: LEGO.com Order PDF / Paste */}
          {tab === 'order' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  <strong>Option A:</strong> Upload a LEGO.com Order PDF (Ctrl+P → Save as PDF).{' '}
                  <strong>Option B (Fastest):</strong> On LEGO.com order page, press{' '}
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px]">
                    Ctrl+A
                  </kbd>{' '}
                  →{' '}
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[11px]">
                    Ctrl+C
                  </kbd>{' '}
                  and paste below. Free GWP items (<code>-</code>) are detected automatically!
                </p>
                <div>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handlePdfUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={parsing}
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
                  >
                    {parsing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{parsing ? 'Reading PDF...' : 'Upload Order PDF'}</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={5}
                value={orderText}
                onChange={(e) => setOrderText(e.target.value)}
                placeholder={`Paste LEGO.com order text here...\nExample:\nMcLaren P1\nItem: 42172\nQuantity: 1\n$449.99\n$422.99\nHalloween Pumpkin\nItem: 40697\nQuantity: 1\n-`}
                className="w-full p-3 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseOrderText}
                  className="px-4 py-2 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-xs font-semibold"
                >
                  Parse Pasted Order
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Quick Bulk List (No Receipt!) */}
          {tab === 'quick' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Perfect for Walmart/Costco/Target sets or older shelves without receipts! Enter{' '}
                <strong>one set per line</strong> — just the set number, or optionally add{' '}
                <code>price, store, condition, date, GWP</code> in any order:
              </p>
              <textarea
                rows={5}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={`42172\n75192, 740, Costco, Sealed\n10316, 450, LEGO.com, Built, 2025-11-28\n40697, 0, LEGO.com, Sealed, GWP\n10311, 39.99, Target, Built`}
                className="w-full p-3 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#D01012]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseQuickList}
                  className="px-4 py-2 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-xs font-semibold"
                >
                  Parse Quick List
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: CSV Upload */}
          {tab === 'csv' && (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-3">
              <p className="text-xs text-slate-600">
                Upload any CSV containing a <code>set_number</code> column (also works with
                BrickVault exported CSVs). Optional columns:{' '}
                <code>purchase_price, purchase_date, store, condition, category, quantity, notes</code>.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Choose CSV File
                </button>
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Template CSV
                </button>
              </div>
            </div>
          )}

          {/* Status Message */}
          {statusMsg && (
            <div
              className={`text-xs px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : statusMsg.type === 'info'
                  ? 'bg-sky-50 border border-sky-200 text-sky-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              <span>{statusMsg.text}</span>
              {statusMsg.type === 'info' && (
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

          {/* Parsed Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-800">
                  Preview ({selectedCount} of {rows.length} selected)
                </h3>
                <button
                  type="button"
                  disabled={enriching || selectedCount === 0}
                  onClick={handleAutoFillAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {enriching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD500]" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FFD500]" />
                  )}
                  <span>
                    {enriching && enrichProgress
                      ? `Auto-Filling ${enrichProgress.done}/${enrichProgress.total}...`
                      : 'Auto-Fill Images & Pieces (Rebrickable)'}
                  </span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="p-2 w-8 text-center">✓</th>
                      <th className="p-2">Set # & Name</th>
                      <th className="p-2">Category</th>
                      <th className="p-2 w-24">{lang === 'zh' ? '实付 ($)' : 'Paid ($)'}</th>
                      <th className="p-2 w-24">{lang === 'zh' ? '官价 MSRP' : 'MSRP ($)'}</th>
                      <th className="p-2 w-24">{lang === 'zh' ? '渠道' : 'Store'}</th>
                      <th className="p-2 w-32">Date</th>
                      <th className="p-2 w-28">Condition</th>
                      <th className="p-2 w-12">Qty</th>
                      <th className="p-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const isDup = existingSetNumbers.has(row.set_number.toUpperCase());
                      return (
                        <tr
                          key={row._rowId}
                          className={row._selected ? 'bg-white' : 'bg-slate-50 opacity-50'}
                        >
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={row._selected}
                              onChange={(e) =>
                                updateRow(row._rowId, { _selected: e.target.checked })
                              }
                            />
                          </td>
                          <td className="p-2 min-w-[200px]">
                            <div className="flex items-center gap-2">
                              {row.image_url ? (
                                <img
                                  src={row.image_url}
                                  alt={row.name}
                                  className="w-9 h-9 object-contain rounded bg-slate-100 p-0.5 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded bg-slate-100 flex items-center justify-center font-mono text-[10px] font-bold text-slate-500 shrink-0">
                                  {row.set_number}
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={row.set_number}
                                    onChange={(e) =>
                                      updateRow(row._rowId, { set_number: e.target.value })
                                    }
                                    className="w-16 px-1.5 py-0.5 border border-slate-200 rounded font-mono text-[11px]"
                                  />
                                  {row._enriched && (
                                    <CheckCircle2
                                      className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                                      aria-label="Enriched"
                                    />
                                  )}
                                  {isDup && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold"
                                      title="A set with this number is already in your vault"
                                    >
                                      <AlertTriangle className="w-3 h-3" /> In Vault
                                    </span>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={row.name}
                                  onChange={(e) => updateRow(row._rowId, { name: e.target.value })}
                                  className="w-full px-1.5 py-0.5 border border-slate-200 rounded text-xs font-medium"
                                />
                                {row._enrichError && (
                                  <p className="text-[10px] text-rose-600">{row._enrichError}</p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-2">
                            <select
                              value={row.category}
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  category: e.target.value as LegoCategory,
                                })
                              }
                              className="px-1.5 py-1 border border-slate-200 rounded bg-white text-[11px]"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {labelCategory(c, lang)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={row.purchase_price}
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  purchase_price: Number(e.target.value) || 0,
                                })
                              }
                              className="w-20 px-1.5 py-1 border border-slate-200 rounded text-xs text-right"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={row.retail_price ?? ''}
                              placeholder="—"
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  retail_price:
                                    e.target.value.trim() !== '' ? Number(e.target.value) : null,
                                })
                              }
                              className="w-20 px-1.5 py-1 border border-slate-200 rounded text-xs text-right text-slate-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.store}
                              onChange={(e) => updateRow(row._rowId, { store: e.target.value })}
                              className="w-24 px-1.5 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="date"
                              value={row.purchase_date ?? ''}
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  purchase_date: e.target.value || null,
                                })
                              }
                              className="px-1.5 py-1 border border-slate-200 rounded text-[11px]"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={row.condition}
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  condition: e.target.value as LegoCondition,
                                })
                              }
                              className="px-1.5 py-1 border border-slate-200 rounded bg-white text-[11px]"
                            >
                              {CONDITIONS.map((c) => (
                                <option key={c} value={c}>
                                  {labelCondition(c, lang)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="1"
                              value={row.quantity}
                              onChange={(e) =>
                                updateRow(row._rowId, {
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-12 px-1.5 py-1 border border-slate-200 rounded text-xs text-center"
                            />
                          </td>
                          <td className="p-2">
                            <button
                              type="button"
                              onClick={() => removeRow(row._rowId)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
          <span className="text-xs text-slate-500">
            {rows.length > 0
              ? `${selectedCount} set(s) ready to import`
              : 'Parse an order, quick list, or CSV above'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || selectedCount === 0}
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-xl bg-[#D01012] hover:bg-[#b50e10] text-white text-xs font-semibold shadow-xs disabled:opacity-50"
            >
              {importing
                ? t('importing', lang)
                : `${t('importSelectedPrefix', lang)} ${selectedCount} ${t(
                    'importSelectedSuffix',
                    lang
                  )}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
