-- =============================================================================
-- BrickVault Migration 001: Add Sold / Gifted / Lost status & sold price/date
-- Run this once in Supabase Dashboard -> SQL Editor on existing databases.
-- =============================================================================

alter table public.lego_sets
  add column if not exists sold_price numeric(10, 2),
  add column if not exists sold_date date;

-- Update condition CHECK constraint to allow 'Sold' and 'Gifted / Lost'
alter table public.lego_sets
  drop constraint if exists lego_sets_condition_check;

alter table public.lego_sets
  add constraint lego_sets_condition_check
  check (condition in (
    'Sealed (MISB)',
    'Built',
    'In Progress',
    'Disassembled',
    'Wishlist',
    'Sold',
    'Gifted / Lost'
  ));

-- Refresh analytical views so active portfolio excludes Sold / Gifted / Lost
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
