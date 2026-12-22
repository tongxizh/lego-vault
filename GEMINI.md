# GEMINI.md — Project Context & Guardrails for AI Coding Agents

## Project Overview
Personal, **$0-cost**, single-household LEGO collection manager (PWA) for desktop and mobile (100–300 sets, USD).
- **Frontend**: React 18 + TypeScript + Vite 6 + Tailwind CSS v4 (`src/`)
- **Serverless API**: Vercel Functions (`api/rebrickable.ts`, `api/market-price.ts`)
- **Database & Auth**: Supabase PostgreSQL (`public.lego_sets` with owner-scoped RLS) + LocalStorage fallback (`src/lib/storage.ts`)
- **Hosting & CI**: Vercel Hobby (auto-deploys `main` + PR previews) & GitHub Actions keep-alive (`.github/workflows/supabase-keepalive.yml`)

## Hard Constraints (Do Not Violate)
1. **Strict $0 Cost**: Never introduce paid APIs, paid hosting tiers, VPS, proxies, runtime LLM calls, or scraper subscriptions without explicit owner approval.
2. **No Secrets in Client Code or Git**:
   - Server-only secrets (`REBRICKABLE_API_KEY`, `BRICKOWL_API_KEY`) must NEVER use the `VITE_` prefix and must stay inside `api/` serverless functions or `.env.local` (gitignored).
   - Never commit `.env`, `.env.local`, personal credentials, or personal Supabase URLs/keys into this **public** repository.
3. **Keep the Single-Table Schema Simple**:
   - Keep `public.lego_sets` as the primary table; do not over-engineer into multi-table normalized catalogs/lot systems unless explicitly requested.
   - All schema changes must be **additive & non-destructive**: add a numbered `supabase/migration_00X_*.sql` file AND update `supabase/schema.sql`.
   - Maintain backward-compatible column detection in `src/lib/storage.ts` so the UI doesn't crash before the user runs a new SQL migration.
4. **Private Auth Only**: Keep public sign-up hidden in `SettingsModal.tsx` (`VITE_ALLOW_SIGNUP` defaults off) and preserve RLS (`auth.uid() = user_id`) on all user tables and `security_invoker = true` on SQL views.
5. **Respect Third-Party Terms**: Never scrape BrickLink, BrickEconomy, or eBay websites; use official/public endpoints only (`rebrickable.com/api/v3`, `brickvault.app/mcp`, `api.brickowl.com/v1`, `api.frankfurter.dev`).

## Key Architecture & Conventions
- **Dual Market Valuation**: `getEffectiveMarketPrice()` in `src/types.ts` values `Sealed (MISB)` / `Wishlist` using `market_price_new`, and `Built` / `In Progress` / `Disassembled` using `market_price_used`. `DashboardStats.tsx` calculates P&L strictly on **priced sets only** vs. their own cost basis.
- **Optimistic UI**: Inline actions (`handleToggleWatch`, `handleQuickPriceUpdate`, `handleDeleteSet`) update React state immediately and call `refreshData(true)` silently — never trigger full-screen loading spinners on minor mutations.
- **Bilingual UI (`en` / `zh`)**: All new user-facing labels must be added to `src/lib/i18n.ts` (`en` and `zh`), while database values (`condition`, `category`) remain canonical English strings matching SQL `CHECK` constraints.
- **Nullable Purchase Date**: `purchase_date` can be `null` ("Not sure"); always sort nulls to the bottom and display `Date unknown` / `日期未知`.
- **PDF Lazy Loading**: Keep `pdfjs-dist` dynamically imported inside `extractTextFromPdf()` in `src/lib/orderParser.ts` so initial mobile bundle stays lean.

## Development Workflow
- **Verify Before Pushing**: Always run `npm run build` (`tsc -b && vite build`) and confirm zero TypeScript or build errors.
- **Branching**: Use feature branches + Pull Requests (`gh pr create`) for multi-file features so Vercel generates a Preview URL; tiny bugfixes may go directly to `main` if requested.
- **GitHub CLI**: On this Windows machine, `gh.exe` is at `C:\Program Files\GitHub CLI\gh.exe` (note: token has `repo` scope, not `workflow` scope, so `.github/workflows/*` edits must be made in GitHub web UI or after `gh auth refresh -s workflow`).
