-- =============================================================================
-- BrickVault Migration 005: Market Watch (Star) & Price Source Provenance
-- Run this once in Supabase Dashboard -> SQL Editor on existing databases.
-- =============================================================================

alter table public.lego_sets
  add column if not exists is_watched boolean not null default false,
  add column if not exists price_source text not null default '';

create index if not exists idx_lego_sets_watched
  on public.lego_sets (is_watched)
  where is_watched = true;
