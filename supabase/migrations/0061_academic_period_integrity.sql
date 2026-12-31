-- H9: one normalized name per organization; only confirmed periods reserve calendar dates.
-- Validate existing rows when installing these checks and indexes. Do not rewrite conflicts.
create extension if not exists btree_gist with schema extensions;

alter table public.academic_periods
  add constraint academic_periods_nonblank_name check (btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')) <> ''),
  add constraint academic_periods_finite_dates check (isfinite(starts_on) and isfinite(ends_on));

create unique index academic_periods_unique_org_name on public.academic_periods
  (org_id, lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))));

-- Integer day offsets leave room for the exclusive upper bound of a range ending
-- on PostgreSQL's last finite date, which daterange cannot canonicalize.
alter table public.academic_periods
  add constraint academic_periods_no_confirmed_overlap exclude using gist (
    org_id with =,
    int8range((starts_on - date '2000-01-01')::bigint, (ends_on - date '2000-01-01')::bigint, '[]') with &&
  ) where (status in ('active', 'closed'));
