import type { LegoCategory, LegoCondition, LegoSetInput } from '../types';

export interface ParsedImportRow extends LegoSetInput {
  _rowId: string;
  _selected: boolean;
  _enriched?: boolean;
  _enrichError?: string;
}

function makeRowId(): string {
  return `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Extracts text from a browser-uploaded PDF file while preserving visual lines
 * (groups text items by Y coordinate so LEGO.com order columns stay aligned).
 * Lazy-loads pdfjs-dist so initial page load stays fast on mobile.
 */
export async function extractTextFromPdf(file: File): Promise<string> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    interface PositionedItem {
      str: string;
      x: number;
      y: number;
    }

    const items: PositionedItem[] = [];
    for (const rawItem of content.items) {
      if ('str' in rawItem && rawItem.str.trim()) {
        const transform = rawItem.transform as number[];
        items.push({
          str: rawItem.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
        });
      }
    }

    // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: string[] = [];
    let currentLine: PositionedItem[] = [];
    let currentY: number | null = null;

    for (const item of items) {
      if (currentY === null || Math.abs(item.y - currentY) <= 4) {
        currentLine.push(item);
        if (currentY === null) currentY = item.y;
      } else {
        currentLine.sort((a, b) => a.x - b.x);
        lines.push(currentLine.map((i) => i.str).join(' '));
        currentLine = [item];
        currentY = item.y;
      }
    }
    if (currentLine.length > 0) {
      currentLine.sort((a, b) => a.x - b.x);
      lines.push(currentLine.map((i) => i.str).join(' '));
    }

    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n');
}

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function tryDetectOrderDate(text: string): string | null {
  // YYYY-MM-DD
  const iso = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // Month DD, YYYY (e.g., October 14, 2024 or Oct 14, 2024)
  const named = text.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i
  );
  if (named) {
    const m = MONTHS[named[1].toLowerCase()];
    const d = named[2].padStart(2, '0');
    if (m) return `${named[3]}-${m}-${d}`;
  }

  // MM/DD/YYYY
  const us = text.match(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(20\d{2})\b/);
  if (us) {
    return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  }

  return null;
}

const NOISE_LINE_RE =
  /^(shipped|delivered|in warehouse|processing|backordered|cancelled|we don'?t have any tracking|track (your )?package|buy again|view order|order summary|order status|shipping|subtotal|tax|total|item:|quantity:|qty:|-|\$[\d,.]+)$/i;

function cleanSetName(raw: string): string {
  return raw
    .replace(/\s*Item:\s*\d+.*$/i, '')
    .replace(/\s*Quantity:\s*\d+.*$/i, '')
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses copied text or PDF text from a LEGO.com Order Details page
 * (and falls back to generic LEGO order / receipt patterns for Walmart, Amazon, Target).
 */
export function parseOrderText(
  rawText: string,
  fallbackDate: string | null,
  defaultStore = 'LEGO.com',
  defaultCondition: LegoCondition = 'Sealed (MISB)'
): { rows: ParsedImportRow[]; detectedDate: string | null } {
  const detectedDate = tryDetectOrderDate(rawText);
  const purchaseDate = detectedDate || fallbackDate || null;

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\u00A0/g, ' ').trim())
    .filter(Boolean);

  const rows: ParsedImportRow[] = [];

  // Strategy 1: Structured LEGO.com Order Details ("Item: 42172", "Quantity: 1", "$449.99", "$422.99" or "-")
  const itemIndices: { lineIdx: number; setNumber: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/\bItem\s*[:#]?\s*(\d{4,7})\b/i);
    if (match) {
      itemIndices.push({ lineIdx: i, setNumber: match[1] });
    }
  }

  if (itemIndices.length > 0) {
    for (let k = 0; k < itemIndices.length; k++) {
      const { lineIdx, setNumber } = itemIndices[k];
      const nextItemIdx = k + 1 < itemIndices.length ? itemIndices[k + 1].lineIdx : lines.length;
      const prevItemIdx = k > 0 ? itemIndices[k - 1].lineIdx : -1;

      // 1. Extract Name: same line before "Item:" OR nearest clean text line above
      let name = '';
      const beforeItemOnSameLine = lines[lineIdx].split(/\bItem\s*[:#]?\s*\d{4,7}/i)[0].trim();
      if (beforeItemOnSameLine && !NOISE_LINE_RE.test(beforeItemOnSameLine)) {
        name = cleanSetName(beforeItemOnSameLine);
      }
      if (!name) {
        for (let j = lineIdx - 1; j > prevItemIdx && j >= lineIdx - 5; j--) {
          const cand = lines[j];
          if (!NOISE_LINE_RE.test(cand) && !/^\$[\d,.]+$/.test(cand) && cand.length >= 2) {
            name = cleanSetName(cand);
            break;
          }
        }
      }

      // 2. Scan chunk from lineIdx up to nextItemIdx (stop at Shipped/Order Summary boundary)
      const chunkLines: string[] = [lines[lineIdx]];
      for (let j = lineIdx + 1; j < nextItemIdx && j <= lineIdx + 8; j++) {
        const l = lines[j];
        if (/^(order summary|subtotal|shipping address|payment method)/i.test(l)) break;
        if (j > lineIdx + 1 && /^(shipped|delivered|in warehouse|processing)\b/i.test(l)) break;
        chunkLines.push(l);
      }
      const chunk = chunkLines.join(' ');

      // Quantity
      const qtyMatch = chunk.match(/\b(?:Quantity|Qty)\s*[:#]?\s*(\d+)\b/i);
      const quantity = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;

      // Prices ($XX.XX)
      const priceMatches = Array.from(chunk.matchAll(/\$([\d,]+\.\d{2})/g)).map((m) =>
        Number(m[1].replace(/,/g, ''))
      );

      let retailPrice: number | null = null;
      let purchasePrice = 0;
      let category: LegoCategory = 'Purchase';

      if (priceMatches.length >= 2) {
        // LEGO.com shows strikethrough MSRP first, discounted paid price second
        retailPrice = priceMatches[0];
        purchasePrice = priceMatches[1];
        if (purchasePrice === 0) category = 'GWP';
      } else if (priceMatches.length === 1) {
        purchasePrice = priceMatches[0];
        retailPrice = priceMatches[0];
        if (purchasePrice === 0) category = 'GWP';
      } else {
        // "-" or "FREE" -> GWP!
        purchasePrice = 0;
        retailPrice = null;
        category = 'GWP';
      }

      rows.push({
        _rowId: makeRowId(),
        _selected: true,
        set_number: setNumber,
        name: name || `LEGO Set #${setNumber}`,
        theme: 'Other',
        category,
        release_year: null,
        pieces: null,
        image_url: '',
        purchase_date: purchaseDate,
        purchase_price: purchasePrice,
        retail_price: retailPrice,
        market_price: null,
        market_price_new: null,
        market_price_used: null,
        market_price_updated_at: null,
        price_source: '',
        is_watched: false,
        sold_price: null,
        sold_date: null,
        store: defaultStore,
        quantity,
        condition: defaultCondition,
        location: '',
        notes: '',
      });
    }

    return { rows, detectedDate };
  }

  // Strategy 2: Generic receipt / order text (Walmart, Amazon, Target, Costco)
  // Look for lines containing "LEGO" + a 4-7 digit set number
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/\blego\b/i.test(line)) continue;
    const setMatch = line.match(/\b(\d{4,6})\b/);
    if (!setMatch) continue;
    const setNumber = setMatch[1];
    // Skip obvious years like 2023-2029 unless no other number
    if (/^20[12]\d$/.test(setNumber)) continue;

    const windowText = [line, lines[i + 1] ?? '', lines[i + 2] ?? ''].join(' ');
    const priceMatch = windowText.match(/\$([\d,]+\.\d{2})/);
    const purchasePrice = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : 0;

    const key = `${setNumber}-${purchasePrice}`;
    if (seen.has(key)) continue;
    seen.add(key);

    rows.push({
      _rowId: makeRowId(),
      _selected: true,
      set_number: setNumber,
      name: cleanSetName(line.replace(/\$([\d,]+\.\d{2})/g, '')) || `LEGO Set #${setNumber}`,
      theme: 'Other',
      category: purchasePrice === 0 ? 'GWP' : 'Purchase',
      release_year: null,
      pieces: null,
      image_url: '',
      purchase_date: purchaseDate,
      purchase_price: purchasePrice,
      retail_price: null,
      market_price: null,
      market_price_new: null,
      market_price_used: null,
      market_price_updated_at: null,
      price_source: '',
      is_watched: false,
      sold_price: null,
      sold_date: null,
      store: defaultStore,
      quantity: 1,
      condition: defaultCondition,
      location: '',
      notes: '',
    });
  }

  return { rows, detectedDate };
}

function matchConditionToken(token: string): LegoCondition | null {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  if (t.includes('seal') || t === 'misb' || t === 'new' || t === 'nib') return 'Sealed (MISB)';
  if (t === 'built' || t === 'used' || t === 'open' || t === 'displayed') return 'Built';
  if (t.includes('progress') || t === 'building') return 'In Progress';
  if (t.includes('disassem') || t === 'parted') return 'Disassembled';
  if (t.includes('wish')) return 'Wishlist';
  if (t === 'sold') return 'Sold';
  if (t.includes('lost') || t.includes('gifted')) return 'Gifted / Lost';
  return null;
}

function matchCategoryToken(token: string): LegoCategory | null {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  if (t === 'gwp' || t.includes('gift with')) return 'GWP';
  if (t.includes('insider') || t.includes('vip') || t.includes('reward')) return 'Insiders Reward';
  if (t === 'gift' || t === 'free') return 'Gift';
  if (t.includes('promo') || t.includes('polybag')) return 'Promo / Polybag';
  if (t === 'purchase' || t === 'bought') return 'Purchase';
  return null;
}

/**
 * Parses quick one-set-per-line entries for older collections without receipts.
 * Supported examples:
 *   42172
 *   75192, 740, Costco, Sealed
 *   10316, 449.99, LEGO.com, Built, 2025-11-28
 *   40697, 0, LEGO.com, Sealed, GWP
 */
export function parseQuickBulkLines(
  rawText: string,
  defaultDate: string | null,
  defaultStore: string,
  defaultCondition: LegoCondition
): ParsedImportRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const rows: ParsedImportRow[] = [];

  for (const line of lines) {
    // Split on comma, tab, or pipe; if none present, split on whitespace
    const parts = /[,|\t]/.test(line)
      ? line.split(/[,|\t]/).map((p) => p.trim()).filter(Boolean)
      : line.split(/\s+/).filter(Boolean);

    if (parts.length === 0) continue;

    // First token containing a 4-7 digit set number
    const setMatch = parts[0].match(/(\d{4,7})/);
    if (!setMatch) continue;
    const setNumber = setMatch[1];

    let purchasePrice = 0;
    let hasExplicitPrice = false;
    let purchaseDate: string | null = defaultDate;
    let store = defaultStore;
    let condition: LegoCondition = defaultCondition;
    let category: LegoCategory = 'Purchase';
    let quantity = 1;

    for (let i = 1; i < parts.length; i++) {
      const tok = parts[i];

      // Date check
      const dt = tryDetectOrderDate(tok);
      if (dt) {
        purchaseDate = dt;
        continue;
      }

      // Quantity check (e.g., x2 or qty:2)
      const qm = tok.match(/^(?:x|qty:?)\s*(\d+)$/i);
      if (qm) {
        quantity = Math.max(1, Number(qm[1]));
        continue;
      }

      // Price check ($450 or 449.99 or 0)
      const pm = tok.match(/^\$?(\d+(?:\.\d{1,2})?)$/);
      if (pm && !hasExplicitPrice) {
        purchasePrice = Number(pm[1]);
        hasExplicitPrice = true;
        continue;
      }

      // Category check
      const cat = matchCategoryToken(tok);
      if (cat) {
        category = cat;
        continue;
      }

      // Condition check
      const cond = matchConditionToken(tok);
      if (cond) {
        condition = cond;
        continue;
      }

      // Otherwise treat as Store name
      store = tok;
    }

    if (hasExplicitPrice && purchasePrice === 0 && category === 'Purchase') {
      category = 'GWP';
    }

    rows.push({
      _rowId: makeRowId(),
      _selected: true,
      set_number: setNumber,
      name: `LEGO Set #${setNumber}`,
      theme: 'Other',
      category,
      release_year: null,
      pieces: null,
      image_url: '',
      purchase_date: purchaseDate,
      purchase_price: purchasePrice,
      retail_price: null,
      market_price: null,
      market_price_new: null,
      market_price_used: null,
      market_price_updated_at: null,
      price_source: '',
      is_watched: false,
      sold_price: null,
      sold_date: null,
      store,
      quantity,
      condition,
      location: '',
      notes: '',
    });
  }

  return rows;
}

function parseCsvRows(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) result.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) result.push(row);
  return result;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

export function parseCsvImport(
  rawCsv: string,
  defaultDate: string | null,
  defaultStore = 'Other',
  defaultCondition: LegoCondition = 'Sealed (MISB)'
): ParsedImportRow[] {
  const matrix = parseCsvRows(rawCsv);
  if (matrix.length < 2) return [];

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIdx = (...aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const iSet = colIdx('setnumber', 'setnum', 'set', 'item', 'number', 'id');
  if (iSet < 0) {
    throw new Error('CSV must include a "set_number" (or "set" / "item") column header.');
  }

  const iName = colIdx('name', 'setname', 'title');
  const iTheme = colIdx('theme', 'series');
  const iCategory = colIdx('category', 'type', 'acquisition');
  const iYear = colIdx('releaseyear', 'year');
  const iPieces = colIdx('pieces', 'parts', 'numparts');
  const iDate = colIdx('purchasedate', 'date', 'orderdate');
  const iPaid = colIdx('purchasepriceusd', 'purchaseprice', 'pricepaid', 'price', 'paid', 'cost');
  const iMsrp = colIdx('retailpriceusd', 'retailprice', 'msrp', 'rrp');
  const iMarket = colIdx('marketpriceusd', 'marketprice');
  const iMarketNew = colIdx('marketpricenewusd', 'marketpricenew', 'newprice');
  const iMarketUsed = colIdx('marketpriceusedusd', 'marketpriceused', 'usedprice');
  const iStore = colIdx('store', 'retailer', 'shop', 'channel');
  const iQty = colIdx('quantity', 'qty');
  const iCond = colIdx('condition', 'status');
  const iLoc = colIdx('location', 'storage');
  const iNotes = colIdx('notes', 'note', 'memo');
  const iImg = colIdx('imageurl', 'image', 'img');

  const rows: ParsedImportRow[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    const setNum = (cols[iSet] ?? '').trim().replace(/^#/, '').replace(/-\d+$/, '');
    if (!setNum) continue;

    const paid = parseOptionalNumber(iPaid >= 0 ? cols[iPaid] : undefined) ?? 0;
    const rawCat = iCategory >= 0 ? cols[iCategory] : '';
    const category = matchCategoryToken(rawCat) ?? (paid === 0 && rawCat ? 'GWP' : 'Purchase');
    const rawCond = iCond >= 0 ? cols[iCond] : '';
    const condition = matchConditionToken(rawCond) ?? defaultCondition;
    const rawDate = iDate >= 0 ? cols[iDate] : '';
    const purchaseDate = tryDetectOrderDate(rawDate) || defaultDate || null;

    rows.push({
      _rowId: makeRowId(),
      _selected: true,
      set_number: setNum,
      name: (iName >= 0 && cols[iName]) || `LEGO Set #${setNum}`,
      theme: (iTheme >= 0 && cols[iTheme]) || 'Other',
      category,
      release_year: parseOptionalNumber(iYear >= 0 ? cols[iYear] : undefined),
      pieces: parseOptionalNumber(iPieces >= 0 ? cols[iPieces] : undefined),
      image_url: (iImg >= 0 && cols[iImg]) || '',
      purchase_date: purchaseDate,
      purchase_price: paid,
      retail_price: parseOptionalNumber(iMsrp >= 0 ? cols[iMsrp] : undefined),
      market_price: parseOptionalNumber(iMarket >= 0 ? cols[iMarket] : undefined),
      market_price_new: parseOptionalNumber(iMarketNew >= 0 ? cols[iMarketNew] : undefined),
      market_price_used: parseOptionalNumber(iMarketUsed >= 0 ? cols[iMarketUsed] : undefined),
      market_price_updated_at: null,
      price_source: '',
      is_watched: false,
      sold_price: null,
      sold_date: null,
      store: (iStore >= 0 && cols[iStore]) || defaultStore,
      quantity: Math.max(1, parseOptionalNumber(iQty >= 0 ? cols[iQty] : undefined) ?? 1),
      condition,
      location: (iLoc >= 0 && cols[iLoc]) || '',
      notes: (iNotes >= 0 && cols[iNotes]) || '',
    });
  }

  return rows;
}

export function downloadCsvTemplate(): void {
  const sample = [
    'set_number,purchase_price,purchase_date,store,condition,category,quantity,notes',
    '42172,422.99,2024-10-14,LEGO.com,Sealed (MISB),Purchase,1,McLaren P1',
    '40697,0,2024-10-14,LEGO.com,Sealed (MISB),GWP,1,Halloween Pumpkin GWP',
    '75192,739.99,2025-05-04,Costco,Built,Purchase,1,No receipt approximate price',
  ].join('\n');

  const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'brickvault-import-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
