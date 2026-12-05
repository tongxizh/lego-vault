# BrickVault — Personal LEGO Collection Tracker

A **$0-cost**, mobile-friendly (PWA) web application to track your LEGO collection, purchase history (USD), store breakdown, and estimated market value.

Built with **React + TypeScript + Tailwind CSS + Supabase (PostgreSQL)** — designed so you can run locally first, back up code on GitHub, analyze your data via standard SQL or exported CSV (`pandas`), and deploy for free on Vercel.

---

## Features

- **Inventory & Purchase Ledger**: Track set number, name, theme, acquisition category (`Purchase`, `GWP`, `Insiders Reward`, `Gift`, `Promo / Polybag`), pieces, purchase date, price paid (USD), official MSRP, store (LEGO.com, Costco, Amazon, Target, Walmart, BrickLink, etc.), quantity, condition (`Sealed (MISB)`, `Built`, `In Progress`, `Disassembled`, `Wishlist`, `Sold`, `Gifted / Lost`), sold price/date, storage location, and notes.
- **Data Scientist Analytics**:
  - KPI dashboard: Owned sets/boxes, Total Spent, Avg Paid Price per Box (excluding `$0` GWPs), Est. Market Value & Unrealized P&L (%), GWP / Free Bonus Collection Value, Realized P&L on Sold sets, Total Bricks & Avg Cents-per-Piece (`¢/pc`).
  - Breakdowns by Store, Theme, Purchase Year, Top ROI Performers, and Best Price-per-Piece deals.
  - One-click **Export CSV** (ready for `pandas.read_csv()`) and **JSON Backup / Restore**.
- **1-Click Market Price Check**: Every set includes direct links to **BrickLink Price Guide**, **BrickEconomy**, **eBay Sold Listings**, and **LEGO.com**, plus inline quick-update for market price.
- **Rebrickable Auto-Fill**: Enter a LEGO set number (e.g., `10316`) and click **Auto-Fill** to automatically fetch the official set name, theme, year, piece count, and box image (uses free Rebrickable API key).
- **Dual Storage Architecture**:
  - **Phase 1 (Out of the box)**: Works immediately with Local Browser Storage (zero account setup needed).
  - **Phase 2 (Cloud Sync)**: Plug in a free **Supabase (PostgreSQL)** project for real-time phone + desktop sync protected by Row Level Security (RLS).

---

## 1. Run Locally

```bash
npm install
npm run dev
```

Open the local URL shown in the terminal (usually `http://localhost:5173`).

---

## 2. Save Project History to GitHub

1. Create a new **Private** (or Public) repository on [github.com/new](https://github.com/new) named `lego-vault` (do not initialize with README).
2. Link and push your local repo:

```bash
git remote add origin https://github.com/<YOUR_USERNAME>/lego-vault.git
git branch -M main
git push -u origin main
```

---

## 3. Enable Rebrickable Auto-Fill (Optional, Free)

1. Sign up for a free account at [rebrickable.com](https://rebrickable.com/) and generate a free API key at [rebrickable.com/api/](https://rebrickable.com/api/).
2. Open BrickVault → **Settings** (gear icon) → paste your key and click **Save**.

---

## 4. Connect Supabase PostgreSQL for Phone + Desktop Sync (Phase 2, Free)

1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** in Supabase and paste the entire contents of `supabase/schema.sql`, then click **Run**.
   - This creates the `public.lego_sets` table, Row Level Security (RLS) policies, and 3 analytical SQL views (`v_lego_portfolio_summary`, `v_lego_spend_by_store`, `v_lego_spend_by_theme`).
3. In Supabase → **Project Settings → API**, copy your **Project URL** and **anon public key**.
4. Create a `.env.local` file in this folder (see `.env.example`):

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

5. Restart `npm run dev`, open **Settings** in BrickVault, and create/sign in with your email + password.

---

## 5. Deploy Free to Vercel & Add to Phone Home Screen (Phase 3)

1. Go to [vercel.com](https://vercel.com/) → **Add New Project** → import your `lego-vault` GitHub repo.
2. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Click **Deploy** (takes ~1 minute, gives you a free HTTPS URL like `https://lego-vault.vercel.app`).
4. **Install on Phone (PWA)**:
   - **iPhone (Safari)**: Open your Vercel URL → tap Share icon → **Add to Home Screen**.
   - **Android (Chrome)**: Open your Vercel URL → tap menu (`⋮`) → **Add to Home screen / Install app**.

---

## 6. Hardening & Preventing 7-Day Free-Tier Pause

1. **Disable Public Sign-ups (Recommended)**:
   - In Supabase Dashboard → **Authentication → Sign In / Providers** → turn OFF **Allow new users to sign up**.
   - Public sign-up is also hidden in the UI by default (`VITE_ALLOW_SIGNUP` must be explicitly `'true'` to show it).
2. **Prevent 7-Day Supabase Inactivity Pause (Free)**:
   - `.github/workflows/supabase-keepalive.yml` pings your Supabase REST endpoint every 4 days via GitHub Actions.
   - Add two Repository Secrets in GitHub (**Settings → Secrets and variables → Actions**):
     - `SUPABASE_URL`
     - `SUPABASE_ANON_KEY`

---

## Disclaimer & Usage Notice

- **Trademark Disclaimer**: LEGO® is a trademark of the LEGO Group of companies which does not sponsor, authorize or endorse this project.
- **Usage & Copyright**: All rights reserved. This repository is published for personal use and portfolio showcase only; no license is granted for commercial redistribution or resale.
