-- =============================================================================
-- BrickVault Migration 003: Dual Market Pricing (New / Sealed vs Used / Built)
-- Run this once in Supabase Dashboard -> SQL Editor on existing databases.
-- =============================================================================

alter table public.lego_sets
  add column if not exists market_price_new numeric(10, 2),
  add column if not exists market_price_used numeric(10, 2);

-- Backfill existing market_price into the matching column based on condition
update public.lego_sets
set market_price_new = market_price
where market_price is not null
  and market_price_new is null
  and condition in ('Sealed (MISB)', 'Wishlist');

update public.lego_sets
set market_price_used = market_price
where market_price is not null
  and market_price_used is null
  and condition not in ('Sealed (MISB)', 'Wishlist');

-- Refresh portfolio summary view to automatically value Sealed at New & Built at Used
create or replace view public.v_lego_portfolio_summary
with (security_invoker = true) as
select
  count(*) as distinct_sets,
  coalesce(sum(quantity), 0) as total_boxes,
  coalesce(sum(coalesce(pieces, 0) * quantity), 0) as total_pieces,
  coalesce(sum(purchase_price * quantity), 0)::numeric(12, 2) as total_spent_usd,
  coalesce(sum(
    case
      when condition = 'Sealed (MISB)'
        then coalesce(market_price_new, market_price, market_price_used, purchase_price)
      else coalesce(market_price_used, market_price, market_price_new, purchase_price)
    end * quantity
  ), 0)::numeric(12, 2) as est_market_value_usd,
  coalesce(sum(
    (
      case
        when condition = 'Sealed (MISB)'
          then coalesce(market_price_new, market_price, market_price_used, purchase_price)
        else coalesce(market_price_used, market_price, market_price_new, purchase_price)
      end - purchase_price
    ) * quantity
  ), 0)::numeric(12, 2) as unrealized_pnl_usd
from public.lego_sets
where condition not in ('Wishlist', 'Sold', 'Gifted / Lost');
