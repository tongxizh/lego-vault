-- =============================================================================
-- BrickVault Migration 004: Allow "Not sure" (NULL) Purchase Date
-- Run this once in Supabase Dashboard -> SQL Editor on existing databases.
-- =============================================================================

alter table public.lego_sets
  alter column purchase_date drop not null,
  alter column purchase_date drop default;
