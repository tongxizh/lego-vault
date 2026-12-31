# BrickVault — Personal LEGO Collection Tracker

A **$0-cost**, mobile-friendly (PWA) web application to track your personal LEGO collection, USD purchase ledger, GWP freebies, and dual **New / Used** market valuations.

Built with **React + TypeScript + Tailwind CSS v4 + Supabase (PostgreSQL) + Vercel Serverless Functions** — designed for single-household desktop & mobile use, with full SQL access and one-click CSV exports ready for `pandas`.

---

## Key Features

### Inventory, Purchase Ledger & Duplicate Protection
- **Complete Set Tracking**: Set number, official name, theme, release year, piece count, box art, acquisition category (`Purchase`, `GWP`, `Insiders Reward`, `Gift`, `Promo / Polybag`), quantity, condition (`Sealed (MISB)`, `Built`, `In Progress`, `Disassembled`, `Wishlist`, `Sold`, `Gifted / Lost`), store (including `China Online Stores` / 国内网购), optional **"Not sure"** purchase date, paid price (USD), official MSRP, sold price/date, location, and notes.
- **Multi-Currency Purchase Input (CNY / EUR / GBP / JPY / CAD / HKD / AUD → USD)**: When buying in China or abroad, enter the foreign amount directly and BrickVault auto-converts to USD using free [Frankfurter](https://www.frankfurter.dev/) **purchase-date historical or live FX rates** — keeping all analytics, ROI, and Market Prices in pure USD with an optional original-currency audit note.
- **Dedicated Wishlist Tab & Auto-Updating Series Checklists**: Separate **Wishlist** tab with its own lightweight Add modal, 3-way view switcher (Cards / Gallery / Sortable Table), live New & Used market pricing, and 1-click **"Got It! Move to Collection"**. Includes **Collector Series Checklists** (Modular Buildings & Botanicals auto-sync yearly via Rebrickable `/api/series`, plus curated Technic 1:8 Supercars & Houses of the World).
- **Mixed-Condition Copy Splitting**: Buying `Quantity >= 2` lets you split copies into separate conditions right on entry (e.g., `1 Built + 2 Sealed`), and editing any multi-copy set includes a **Split 1 Copy** button when you open one box later.
- **Duplicate Purchase Warning**: Entering a set number that already exists in your vault immediately displays an amber warning listing your existing copies (condition, store, date, paid price) to prevent accidental duplicate buys.
- **Three Views + Multi-Column Sortable Table**: Switch seamlessly on both **mobile and desktop** between **Detailed Cards**, **Photo Gallery Wall** (2-col on mobile, up to 6-col on desktop), and **Compact List / Sortable Data Table** (supports SQL-style multi-column sorting via `Shift+Click` or the `+ Then by` bar across `YEAR`, `SET #`, `PIECES`, `PAID`, `NEW MARKET`, `BUILT / USED`, and `ROI`). Clicking any set photo or title opens its detail modal directly.
- **1-Tap Quick Filters & Bilingual UI (`中文 / EN`)**: Always-visible horizontally scrollable filter pills (`All`, `⭐ Watched`, `🎁 GWP / Free`, `Sealed`, `Built`, `In Progress`, `Disassembled`, `Wishlist`, `Sold`) plus an instant Chinese / English UI toggle.

### 3-in-1 Smart Batch Importer
Click **Import** in the top bar to add sets in bulk without manual CSV formatting:
1. **LEGO.com Order (PDF / Copy-Paste)**: Upload a saved LEGO.com order PDF (parsed locally in the browser via lazy-loaded `pdfjs-dist`) or simply `Ctrl+A → Ctrl+C` paste the order page. Automatically detects strikethrough MSRP vs. discounted paid price, quantity, order date, and `-` free GWP items.
2. **Quick List (No Receipt)**: Enter one set per line (`42172` or `75192, 740, Costco, Sealed`) for older shelves or Walmart/Target/Costco purchases.
3. **CSV Upload**: Flexible column mapping with a downloadable template CSV.
- Includes duplicate detection (`In Vault` badge) and automatic batch **Rebrickable Auto-Fill**.

### Free Dual-Source Market Pricing & Market Watch
- **⭐ Market Watch**: Star your high-value sets from any card, gallery tile, table row, or modal, then click **Refresh Watched Prices** (e.g., once a month) — or **Fetch Live Price** per set.
- **Dual New / Built Valuation (`/api/market-price`)**:
  - **New / Sealed Market (USD)**: Powered by [brickvault.app](https://brickvault.app/docs/lego-price-api) public MCP (direct US USD valuation + MSRP), falling back to Brick Owl.
  - **Built / Used Market (USD)**: Powered by the official [Brick Owl API](https://www.brickowl.com/api_docs) (`catalog/id_lookup` + `catalog/price_history` 6-month/2-year sold averages) with live GBP → USD conversion via [Frankfurter](https://www.frankfurter.dev/).
  - **Smart Valuation Matching**: Sealed sets automatically value at **New Market**, while Built / In Progress / Disassembled sets value at **Built / Used Market** — with both numbers displayed side by side.
- **Manual Research Links**: Every set also links directly to BrickLink Price Guide, BrickEconomy, eBay Sold Listings, and LEGO.com.

### Data Scientist Analytics & Portability
- **Interactive Recharts Analytics Dashboard (Lazy-Loaded)**:
  1. **Annual & Cumulative Spend**: Yearly spend bars overlaid with cumulative total investment curve.
  2. **Collection Status & Build Backlog Donut**: Toggle between **By Boxes** and **By Bricks** to track Sealed (MISB) backlog vs. Built progress.
  3. **Top Themes: Cost vs. Est. Market Value**: Grouped horizontal comparison across your top themes with unrealized P&L tooltips.
  4. **Price vs. Piece Count Efficiency Scatter Plot**: Plots every paid set against LEGO's classic **10¢/brick** dashed benchmark line.
  5. **MSRP Discount & Deal Hunter Score**: Tracks total dollars saved vs. Official MSRP, average % discount, and Top 5 best deals.
  6. **Spending by Store Donut + Ranked Share**: Includes a 1-click **Unify China Stores** cleanup helper for merging fragmented entries into `China Online Stores`.
- **Rigorous Priced-Only P&L & Leaderboards**: `Est. Market Value` computes gain and ROI strictly on priced sets against their own cost basis (never diluted by unpriced sets), alongside `Avg / paid box` (excluding `$0` GWPs), **GWP Bonus Value**, **Sold Realized P&L**, Top 5 ROI Performers, and Top 5 Best `¢/piece` Deals.
- **SQL & CSV Ready**: Export CSV (for `pandas.read_csv()` / Excel) or full JSON backup anytime, or query the PostgreSQL views directly in Supabase (`v_lego_portfolio_summary`, `v_lego_realized_pnl`, `v_lego_spend_by_store`, `v_lego_spend_by_theme`, `v_lego_by_category`).

---

## Project Structure

```text
├── api/
│   ├── rebrickable.ts          # Vercel Serverless proxy for Rebrickable API (keeps key server-side)
│   ├── market-price.ts         # Vercel Serverless dual-source price lookup (BrickVault MCP + Brick Owl + FX)
│   └── series.ts               # Vercel Serverless auto-updating collector series catalog (7-day edge cache)
├── src/
│   ├── App.tsx                 # Main layout (Collection / Wishlist / Analytics), quick filters, optimistic watch
│   ├── types.ts                # Core LEGO models & condition-aware market price helper
│   ├── components/             # DashboardStats, AnalyticsDashboard (Recharts), WishlistView, WishlistModal, SetCard, SetGallery, SetTable, SetFormModal, BatchImportModal, SettingsModal
│   └── lib/                    # storage, orderParser, rebrickable, marketPrice, seriesCatalog, fx, i18n, format
├── supabase/
│   ├── schema.sql              # Full PostgreSQL schema, RLS policies, and analytical views (for fresh setup)
│   └── migration_001..005.sql  # Incremental additive migrations for existing databases
├── scripts/                    # Optional local BrickLink OAuth 1.0 Python sync script (for BrickLink sellers)
└── .github/workflows/
    └── supabase-keepalive.yml  # Runs every 2 days to prevent Supabase free-tier 7-day inactivity pause
```

---

## Setup & Deployment Guide ($0 Cost)

### 1. Run Locally

```bash
npm install
npm run dev
```

Works out of the box in **Local Browser Storage** mode (no accounts required).

### 2. Connect Supabase PostgreSQL (Phone + Desktop Sync)

1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** and run `supabase/schema.sql` (creates `public.lego_sets`, RLS policies, and analytical views).
3. Also create the 1-row keep-alive heartbeat function in **SQL Editor** so GitHub Actions can keep your free database active:
   - Create table `public.keep_alive (id integer primary key check (id = 1), last_ping_at timestamptz not null default now())` with RLS enabled, and a `security definer` RPC function `public.ping_keep_alive()` granted to `anon, authenticated`.
4. Copy your **Project URL** and **Publishable / anon key** into `.env.local` (see `.env.example`).
5. Create your personal account, sign in, then disable public sign-ups in **Supabase → Authentication → Sign In / Providers → Allow new users to sign up (OFF)**.

### 3. Deploy Free to Vercel & Install as Mobile PWA

1. Import your GitHub repository on [vercel.com](https://vercel.com/).
2. Add **Environment Variables** in Vercel (`Production and Preview`):
   - `VITE_SUPABASE_URL` — Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` — Supabase Publishable / anon key
   - `REBRICKABLE_API_KEY` *(server-only, no `VITE_` prefix)* — Free key from [rebrickable.com/api/](https://rebrickable.com/api/)
   - `BRICKOWL_API_KEY` *(server-only, no `VITE_` prefix)* — Free key from [brickowl.com/user/api_keys](https://www.brickowl.com/user/api_keys)
3. Click **Deploy**.
4. **Install on Phone (PWA)**:
   - **iPhone (Safari)**: Open your Vercel URL → Share → **Add to Home Screen**.
   - **Android (Chrome)**: Open your Vercel URL → Menu (`⋮`) → **Add to Home screen / Install app**.

### 4. Keep Supabase Free Tier Awake Automatically

Add two GitHub Repository Secrets (**Settings → Secrets and variables → Actions**):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

`.github/workflows/supabase-keepalive.yml` calls `POST /rest/v1/rpc/ping_keep_alive` every 2 days (executing a real 1-row `UPDATE` transaction so the free project never pauses).

---

## Data Attribution, Disclaimer & Usage Notice

- **Data Sources**: Set metadata & imagery via [Rebrickable API](https://rebrickable.com/api/); New/Sealed market valuations via [brickvault.app](https://brickvault.app/) public MCP; Used/Built sold averages via [Brick Owl API](https://www.brickowl.com/); GBP/USD FX via [Frankfurter](https://www.frankfurter.dev/). Note: This personal project is unaffiliated with `brickvault.app`.
- **Trademark Disclaimer**: LEGO® is a trademark of the LEGO Group of companies which does not sponsor, authorize or endorse this project.
- **Usage & Copyright**: All rights reserved. This repository is published for personal use and portfolio showcase only; no license is granted for commercial redistribution or resale.
