-- S1: immutable server-recorded copy provenance; no linked-copy synchronization.
-- Neither the browser nor catalog readers receive access to this private state.
create table private.public_copy_provenance (
  song_id uuid primary key references public.songs(id) on delete cascade,
  source_id uuid not null references public.public_songs(id)
);
alter table private.public_copy_provenance enable row level security;
revoke all on private.public_copy_provenance from public, anon, authenticated;

create or replace function private.copy_public_song_to_repertoire(p_public_song_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_owner        uuid := (select auth.uid());
  v_public_song  public.public_songs%rowtype;
  v_song         public.songs%rowtype;
  v_chart        public.chart_files%rowtype;
  v_version      public.song_versions%rowtype;
  v_new_song_id  uuid;
  v_new_chart_id uuid;
  v_key          text;
  v_body         text;
begin
  -- initPlan guard (0002 line 130 shape): no session → no copy
  if v_owner is null then
    raise exception 'Song not found.';
  end if;

  -- single live public entry only
  select * into v_public_song
  from public.public_songs
  where id = p_public_song_id
    and status = 'live';
  if not found then
    raise exception 'Song not found.';
  end if;

  select * into v_song
  from public.songs
  where id = v_public_song.song_id;
  if not found then
    raise exception 'Song not found.';
  end if;

  -- newest non-deleted chart + newest version (flattenSong selection order,
  -- src/lib/songs.js lines 55-67)
  select * into v_chart
  from public.chart_files
  where song_id = v_song.id
    and soft_deleted = false
  order by created_at desc
  limit 1;
  if not found then
    raise exception 'Song not found.';
  end if;

  select * into v_version
  from public.song_versions
  where song_id = v_song.id
  order by created_at desc
  limit 1;
  if not found then
    raise exception 'Song not found.';
  end if;

  v_key  := coalesce(v_version.base_key, '');
  v_body := coalesce(v_chart.content, '');

  -- 1. songs row, owned by the caller
  insert into public.songs (org_id, branch_id, title, artist, genre, created_by)
  values (v_song.org_id, v_song.branch_id, v_song.title, v_song.artist, v_song.genre, v_owner)
  returning id into v_new_song_id;

  -- 2. chart_files row (inline ChordPro text carried over as-is)
  insert into public.chart_files (song_id, format, object_key, content, size_bytes)
  values (v_new_song_id, 'chordpro', gen_random_uuid()::text, v_body, length(v_body))
  returning id into v_new_chart_id;

  -- 3. song_versions row — version 1 'Original', readiness recomputed
  insert into public.song_versions
    (song_id, name, number, chart_file_id, base_key, base_tempo,
     duration_seconds, is_ready, owner_id, created_by)
  values
    (v_new_song_id, 'Original', 1, v_new_chart_id, v_version.base_key,
     v_version.base_tempo, v_version.duration_seconds,
     (btrim(v_key) <> '' and btrim(v_body) <> ''), v_owner, v_owner);

  insert into private.public_copy_provenance (song_id, source_id)
  values (v_new_song_id, p_public_song_id);

  return v_new_song_id;
end $$;


-- Keep the existing publish RPC and all its guards unchanged. At insert time,
-- reject any explicit lineage that conflicts with recorded provenance.
-- A withdrawn source still establishes provenance but yields no source metadata.
create function private.record_public_copy_lineage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_source uuid;
begin
  select source_id into v_source from private.public_copy_provenance
  where song_id = new.song_id;
  if found and new.lineage is not null and new.lineage <> v_source then
    raise exception 'Lineage conflicts with the recorded source.';
  end if;
  if found then new.lineage := v_source; end if;
  return new;
end $$;
revoke all on function private.record_public_copy_lineage() from public, anon, authenticated;
create trigger public_copy_lineage before insert on public.public_songs
for each row execute function private.record_public_copy_lineage();

-- Append only the existing public lineage identifier. Invoker RLS and grants
-- stay unchanged; resolving titles uses catalog rows already visible to readers.
create or replace view public.public_library_entries
with (security_invoker = true) as
select ps.id, ps.song_id, ps.contributor_id, ps.license, ps.license_confirmed,
  ps.status, ps.updated_at, s.title, s.artist, s.genre,
  p.display_name as contributor_name, ps.lineage
from public.public_songs ps
join public.songs s on s.id = ps.song_id
join public.profiles p on p.id = ps.contributor_id
where ps.status = 'live';
