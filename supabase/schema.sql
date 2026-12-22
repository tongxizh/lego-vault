-- =============================================================================
-- BrickVault — Supabase (PostgreSQL) Schema
-- Run this entire script once in your Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Main collection table
create table if not exists public.lego_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,

  -- LEGO catalog metadata
  set_number text not null,
  name text not null,
  theme text not null default 'Other',
  category text not null default 'Purchase'
    check (category in ('Purchase', 'GWP', 'Insiders Reward', 'Gift', 'Promo / Polybag')),
  release_year integer,
  pieces integer,
  image_url text default '',

  -- Purchase & valuation ledger (USD)
  purchase_date date,
  purchase_price numeric(10, 2) not null default 0,
  retail_price numeric(10, 2),
  market_price numeric(10, 2),
  market_price_new numeric(10, 2),
  market_price_used numeric(10, 2),
  market_price_updated_at date,
  price_source text not null default '',
  is_watched boolean not null default false,
  sold_price numeric(10, 2),
  sold_date date,
  store text not null default 'LEGO.com',
  quantity integer not null default 1 check (quantity >= 1),

  -- Collection status & storage
  condition text not null default 'Sealed (MISB)'
    check (condition in ('Sealed (MISB)', 'Built', 'In Progress', 'Disassembled', 'Wishlist', 'Sold', 'Gifted / Lost')),
  location text default '',
  notes text default '',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Helpful indexes for fast filtering & analytics
create index if not exists idx_lego_sets_user_id on public.lego_sets (user_id);
create index if not exists idx_lego_sets_set_number on public.lego_sets (set_number);
create index if not exists idx_lego_sets_purchase_date on public.lego_sets (purchase_date desc);
create index if not exists idx_lego_sets_theme on public.lego_sets (theme);
create index if not exists idx_lego_sets_category on public.lego_sets (category);
create index if not exists idx_lego_sets_watched on public.lego_sets (is_watched) where is_watched = true;

-- 3. Auto-update updated_at timestamp on edits
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_lego_sets_updated_at on public.lego_sets;
create trigger trg_lego_sets_updated_at
  before update on public.lego_sets
  for each row execute function public.set_updated_at();

-- 4. Row Level Security (RLS): Only YOU can read/write your own collection
alter table public.lego_sets enable row level security;

drop policy if exists "Users can view their own lego sets" on public.lego_sets;
create policy "Users can view their own lego sets"
  on public.lego_sets for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own lego sets" on public.lego_sets;
create policy "Users can insert their own lego sets"
  on public.lego_sets for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own lego sets" on public.lego_sets;
create policy "Users can update their own lego sets"
  on public.lego_sets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own lego sets" on public.lego_sets;
create policy "Users can delete their own lego sets"
  on public.lego_sets for delete
  using (auth.uid() = user_id);

-- 5. Data Scientist Bonus: Analytical SQL Views (uses caller's RLS via security_invoker)
create or replace view public.v_lego_portfolio_summary
with (security_invoker = true) as
select
  count(*) as distinct_sets,
  coalesce(sum(quantity), 0) as total_boxes,
  coalesce(sum(coalesce(pieces, 0) * quantity), 0) as total_pieces,
  coalesce(sum(purchase_price * quantity), 0)::numeric(12, 2) as total_spent_usd,
  coalesce(sum(coalesce(market_price, purchase_price) * quantity), 0)::numeric(12, 2) as est_market_value_usd,
  coalesce(sum((coalesce(market_price, purchase_price) - purchase_price) * quantity), 0)::numeric(12, 2) as unrealized_pnl_usd
from public.lego_sets
where condition not in ('Wishlist', 'Sold', 'Gifted / Lost');

create or replace view public.v_lego_realized_pnl
with (security_invoker = true) as
select
  count(*) as sold_sets,
  coalesce(sum(quantity), 0) as sold_boxes,
  coalesce(sum(purchase_price * quantity), 0)::numeric(12, 2) as original_cost_usd,
  coalesce(sum(coalesce(sold_price, purchase_price) * quantity), 0)::numeric(12, 2) as total_proceeds_usd,
  coalesce(sum((coalesce(sold_price, purchase_price) - purchase_price) * quantity), 0)::numeric(12, 2) as realized_pnl_usd
from public.lego_sets
where condition = 'Sold';

create or replace view public.v_lego_spend_by_store
with (security_invoker = true) as
select
  store,
  sum(quantity) as boxes,
  sum(purchase_price * quantity)::numeric(12, 2) as total_spent_usd,
  avg(purchase_price)::numeric(10, 2) as avg_price_usd
from public.lego_sets
where condition <> 'Wishlist'
group by store
order by total_spent_usd desc;

create or replace view public.v_lego_spend_by_theme
with (security_invoker = true) as
select
  theme,
  sum(quantity) as boxes,
  sum(coalesce(pieces, 0) * quantity) as total_pieces,
  sum(purchase_price * quantity)::numeric(12, 2) as total_spent_usd,
  sum(coalesce(market_price, purchase_price) * quantity)::numeric(12, 2) as est_market_value_usd
from public.lego_sets
where condition <> 'Wishlist'
group by theme
order by total_spent_usd desc;

create or replace view public.v_lego_by_category
with (security_invoker = true) as
select
  category,
  count(*) as distinct_sets,
  coalesce(sum(quantity), 0) as total_boxes,
  coalesce(sum(coalesce(pieces, 0) * quantity), 0) as total_pieces,
  coalesce(sum(purchase_price * quantity), 0)::numeric(12, 2) as total_spent_usd,
  coalesce(sum(coalesce(market_price, purchase_price) * quantity), 0)::numeric(12, 2) as est_market_value_usd
from public.lego_sets
where condition not in ('Wishlist', 'Sold', 'Gifted / Lost')
group by category
order by est_market_value_usd desc;
