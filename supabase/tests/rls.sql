-- Manual RLS + RPC check for 0001_patterns.sql.
-- Run the whole file in the Supabase SQL editor (as postgres) AFTER the migration.
-- Every check raises an exception on failure. A clean run means PASS.
-- Everything happens in one transaction and is rolled back, so nothing is left behind.

begin;

-- Two throwaway users: A owns the pattern, B is a stranger.
insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'rls-check-a@example.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'rls-check-b@example.test');

-- ── As A ──────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

-- 1. A inserts a pattern (owner_id comes from the default auth.uid()).
do $$
declare
  v_owner uuid;
begin
  insert into public.patterns (title, share_token, doc)
  values (
    'RLS check',
    'rls-check-token-000000000',
    '{"version":1,"room":{"w":1000,"h":600},"objects":[
      {"id":"t1","kind":"rect","x":0,"y":0,"w":120,"h":60,"number":1,
       "guests":[{"id":"g1","name":"Ana","note":"Vegan"},{"id":"g2","name":"Bo"}]},
      {"id":"w1","kind":"wall","x":0,"y":100,"w":200,"h":16},
      {"id":"t2","kind":"round","x":300,"y":0,"w":80,"h":80,"number":2,
       "guests":[{"id":"g3","name":"Cy","note":"Wheelchair"}]}
    ]}'::jsonb
  )
  returning owner_id into v_owner;

  if v_owner is distinct from 'a0000000-0000-4000-8000-00000000000a'::uuid then
    raise exception 'FAIL 1: owner_id should be A, got %', v_owner;
  end if;
end $$;

-- 2. A cannot insert a row owned by B.
do $$
begin
  begin
    insert into public.patterns (owner_id, title)
    values ('b0000000-0000-4000-8000-00000000000b', 'Hijack');
    raise exception 'FAIL 2: A inserted a pattern owned by B';
  exception when insufficient_privilege then
    null; -- expected: new row violates row-level security policy
  end;
end $$;

-- ── As B ──────────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub":"b0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

-- 3. B sees, updates and deletes nothing of A's.
do $$
declare
  n integer;
begin
  select count(*) into n from public.patterns;
  if n <> 0 then raise exception 'FAIL 3a: B can see % pattern(s)', n; end if;

  update public.patterns set title = 'Stolen' where share_token = 'rls-check-token-000000000';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 3b: B updated % row(s)', n; end if;

  delete from public.patterns where share_token = 'rls-check-token-000000000';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 3c: B deleted % row(s)', n; end if;
end $$;

-- ── As anon ───────────────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

-- 4. anon cannot read the table at all.
do $$
declare
  n integer;
begin
  begin
    select count(*) into n from public.patterns;
    raise exception 'FAIL 4: anon could select from patterns';
  exception when insufficient_privilege then
    null; -- expected: permission denied
  end;
end $$;

-- 5. Sharing is off by default, and a wrong token gives null.
do $$
begin
  if public.get_shared_pattern('rls-check-token-000000000') is not null then
    raise exception 'FAIL 5a: RPC returned data while sharing is off';
  end if;
  if public.get_shared_pattern('wrong-token') is not null then
    raise exception 'FAIL 5b: RPC returned data for a wrong token';
  end if;
end $$;

-- A turns sharing on (notes still hidden).
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
update public.patterns set share_enabled = true
where share_token = 'rls-check-token-000000000';

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

-- 6. Notes are stripped; names, object order and non-table objects are kept.
do $$
declare
  r jsonb := public.get_shared_pattern('rls-check-token-000000000');
begin
  if r is null then raise exception 'FAIL 6a: RPC returned null while sharing is on'; end if;
  if r::text like '%"note"%' then raise exception 'FAIL 6b: notes leaked: %', r; end if;
  if r->>'title' <> 'RLS check' then raise exception 'FAIL 6c: wrong title %', r->>'title'; end if;
  if (r->'show_notes')::boolean is distinct from false then
    raise exception 'FAIL 6d: show_notes should be false';
  end if;
  if (select jsonb_agg(o->>'id') from jsonb_array_elements(r->'doc'->'objects') o)
     <> '["t1","w1","t2"]'::jsonb then
    raise exception 'FAIL 6e: object order changed: %', r->'doc'->'objects';
  end if;
  if r->'doc'->'objects'->0->'guests' <> '[{"id":"g1","name":"Ana"},{"id":"g2","name":"Bo"}]'::jsonb
     or r->'doc'->'objects'->2->'guests' <> '[{"id":"g3","name":"Cy"}]'::jsonb then
    raise exception 'FAIL 6f: guests changed: %', r->'doc'->'objects';
  end if;
  if r->'doc'->'objects'->1 <> '{"id":"w1","kind":"wall","x":0,"y":100,"w":200,"h":16}'::jsonb then
    raise exception 'FAIL 6g: wall changed: %', r->'doc'->'objects'->1;
  end if;
  if r->'doc'->'room' <> '{"w":1000,"h":600}'::jsonb then
    raise exception 'FAIL 6h: room changed: %', r->'doc'->'room';
  end if;
end $$;

-- A turns notes on.
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
update public.patterns set show_notes = true
where share_token = 'rls-check-token-000000000';

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

-- 7. With show_notes on, the notes come through.
do $$
declare
  r jsonb := public.get_shared_pattern('rls-check-token-000000000');
begin
  if (r->'show_notes')::boolean is distinct from true then
    raise exception 'FAIL 7a: show_notes should be true';
  end if;
  if r->'doc'->'objects'->0->'guests'->0->>'note' is distinct from 'Vegan'
     or r->'doc'->'objects'->2->'guests'->0->>'note' is distinct from 'Wheelchair' then
    raise exception 'FAIL 7b: notes missing: %', r->'doc'->'objects';
  end if;
end $$;

reset role;
select 'PASS: all RLS and get_shared_pattern checks succeeded' as result;

rollback;
