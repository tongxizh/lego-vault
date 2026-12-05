-- =============================================================================
-- BrickVault Migration 002: Add Acquisition Category (Purchase, GWP, Rewards, Gift)
-- Run this once in Supabase Dashboard -> SQL Editor on existing databases.
-- =============================================================================

alter table public.lego_sets
  add column if not exists category text not null default 'Purchase';

alter table public.lego_sets
  drop constraint if exists lego_sets_category_check;

alter table public.lego_sets
  add constraint lego_sets_category_check
  check (category in (
    'Purchase',
    'GWP',
    'Insiders Reward',
    'Gift',
    'Promo / Polybag'
  ));

create index if not exists idx_lego_sets_category on public.lego_sets (category);

-- Analytical view grouped by acquisition category (e.g., total GWP bonus value)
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
