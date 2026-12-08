-- S1: transaction-only public RPC/catalog regression; expects 11 PASS / 0 FAIL.
-- Run on a migrated, seeded database with psql -X -v ON_ERROR_STOP=1.
-- Always rolls back; never reset a user's stack for this smoke.
begin;
set client_min_messages to notice;
update public.profiles set date_of_birth = '1990-01-01'
where id = '10000000-0000-0000-0000-000000000001';
insert into public.chart_files (id, song_id, format, object_key, content, size_bytes)
values ('54000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'chordpro', 'lineage-smoke', '[C]Test', 7);
insert into public.song_versions (song_id, name, number, chart_file_id, base_key, created_by)
values ('20000000-0000-0000-0000-000000000001', 'Lineage smoke', 5400, '54000000-0000-0000-0000-000000000001', 'C', '10000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  source_id uuid;
  copied_id uuid;
  derivative_id uuid;
  alternate_id uuid;
  recorded uuid;
  before_count integer;
begin
  source_id := public.publish_song_to_library(
    '20000000-0000-0000-0000-000000000001', 'CC-BY-4.0', true);
  copied_id := public.copy_public_song_to_repertoire(source_id);
  select count(*) into before_count from public.public_songs;
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', false);
    raise exception 'FAIL: license confirmation accepted';
  exception when others then
    if sqlerrm <> 'License confirmation required before publishing.' then raise; end if;
  end;
  begin
    perform public.publish_song_to_library(copied_id, 'unsupported', true);
    raise exception 'FAIL: unsupported license accepted';
  exception when others then
    if sqlerrm <> 'Unsupported license.' then raise; end if;
  end;
  if (select count(*) from public.public_songs) <> before_count then raise exception 'FAIL: rejected publish changed catalog'; end if;
  raise notice 'PASS: license safeguards preserved';
  set local role postgres;
  update public.profiles set date_of_birth = null where id = auth.uid();
  set local role authenticated;
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
    raise exception 'FAIL: unknown date of birth accepted';
  exception when others then
    if sqlerrm <> 'Complete your date of birth before publishing.' then raise; end if;
  end;
  set local role postgres;
  update public.profiles set date_of_birth = (current_date - interval '10 years')::date where id = auth.uid();
  set local role authenticated;
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
    raise exception 'FAIL: minor published without approval';
  exception when others then
    if sqlerrm <> 'Guardian approval required for public sharing' then raise; end if;
  end;
  set local role postgres;
  update public.profiles set date_of_birth = '1990-01-01' where id = auth.uid();
  set local role authenticated;
  if (select count(*) from public.public_songs) <> before_count then raise exception 'FAIL: rejected sharing changed catalog'; end if;
  raise notice 'PASS: date-of-birth and guardian safeguards preserved';
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
    raise exception 'FAIL: non-owner publish accepted';
  exception when others then
    if sqlerrm <> 'Song not found.' then raise; end if;
  end;
  perform set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  if (select count(*) from public.public_songs) <> before_count then raise exception 'FAIL: rejected owner changed catalog'; end if;
  raise notice 'PASS: owner safeguard preserved';
  alternate_id := public.publish_song_to_library(
    '20000000-0000-0000-0000-000000000002', 'CC-BY-4.0', true, source_id);
  if not exists (select 1 from public.public_songs where id = alternate_id and lineage = source_id) then
    raise exception 'FAIL: prior optional-lineage contract changed';
  end if;
  raise notice 'PASS: prior four-argument publish shape preserved';
  before_count := (select count(*) from public.public_library_entries);
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', true, alternate_id);
    raise exception 'FAIL: conflicting lineage accepted';
  exception when others then
    if sqlerrm <> 'Lineage conflicts with the recorded source.' then raise; end if;
  end;
  if (select count(*) from public.public_library_entries) <> before_count
     or exists (select 1 from public.public_songs where song_id = copied_id) then
    raise exception 'FAIL: conflicting publish created an entry';
  end if;
  raise notice 'PASS: conflicting lineage is rejected without publication';
  derivative_id := public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
  select lineage into recorded from public.public_songs where id = derivative_id;
  if recorded is distinct from source_id then raise exception 'FAIL: copied contribution lost lineage'; end if;
  raise notice 'PASS: copy and publish record source';
  select lineage into recorded from public.public_library_entries where id = derivative_id;
  if recorded is distinct from source_id then raise exception 'FAIL: catalog lost lineage'; end if;
  raise notice 'PASS: catalog exposes derivative source';
  select lineage into recorded from public.public_songs where id = source_id;
  if recorded is not null then raise exception 'FAIL: original contribution became derivative'; end if;
  raise notice 'PASS: original publish remains standalone';
  begin
    perform public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
    raise exception 'FAIL: duplicate accepted';
  exception when others then
    if sqlerrm <> 'Song already published.' then raise; end if;
  end;
  raise notice 'PASS: duplicate safeguard preserved';
  if not exists (select 1 from public.songs where id = copied_id and created_by = auth.uid())
     or not exists (select 1 from public.chart_files where song_id = copied_id and content = '[C]Test') then
    raise exception 'FAIL: standalone copy changed';
  end if;
  raise notice 'PASS: standalone owned copy retains chart';
  perform public.withdraw_public_song(source_id);
  perform public.withdraw_public_song(derivative_id);
  derivative_id := public.publish_song_to_library(copied_id, 'CC-BY-4.0', true);
  select lineage into recorded from public.public_library_entries where id = derivative_id;
  if recorded is distinct from source_id
     or exists (select 1 from public.public_library_entries where id = source_id) then
    raise exception 'FAIL: withdrawn source provenance or visibility changed';
  end if;
  raise notice 'PASS: withdrawn source stays hidden while provenance survives';
end $$;
rollback;
