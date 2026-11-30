-- 0053 — publish public.gigs for realtime.
--
-- The home's next-gig card re-reads on change; without this the table emits
-- nothing (only setlists and notifications were ever added to the publication).
-- Realtime still applies RLS, and the client filters by owner_id, so this
-- exposes no rows the caller could not already select.
alter publication supabase_realtime add table public.gigs;
