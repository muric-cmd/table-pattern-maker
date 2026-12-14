-- 0001: patterns table, RLS, and the public read RPC (PRD §6, FR-17, NFR-04).
-- Applied by hand in the Supabase SQL editor. Safe to run again.

create extension if not exists pgcrypto with schema extensions;

-- ── Table ─────────────────────────────────────────────────────────────
create table if not exists public.patterns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  title text not null default 'My venue'
    constraint patterns_title_length check (char_length(title) between 1 and 80),
  doc jsonb not null default '{"version":1,"room":{"w":1000,"h":600},"objects":[]}'::jsonb
    constraint patterns_doc_size check (pg_column_size(doc) < 512000),
  share_token text not null unique
    default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'),
  share_enabled boolean not null default false,
  show_notes boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists patterns_owner_id_idx on public.patterns (owner_id);

-- ── updated_at trigger ────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists patterns_set_updated_at on public.patterns;
create trigger patterns_set_updated_at
  before update on public.patterns
  for each row execute function public.set_updated_at();

-- ── Row level security: owners only, no anon access ───────────────────
alter table public.patterns enable row level security;

drop policy if exists "Owners can read their patterns" on public.patterns;
create policy "Owners can read their patterns"
  on public.patterns for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Owners can create their patterns" on public.patterns;
create policy "Owners can create their patterns"
  on public.patterns for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners can update their patterns" on public.patterns;
create policy "Owners can update their patterns"
  on public.patterns for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners can delete their patterns" on public.patterns;
create policy "Owners can delete their patterns"
  on public.patterns for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.patterns from anon;

-- ── Public read for viewers: notes are stripped here, never in the client ─
create or replace function public.get_shared_pattern(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_doc jsonb;
  v_show_notes boolean;
begin
  select p.title, p.doc, p.show_notes
    into v_title, v_doc, v_show_notes
    from public.patterns p
   where p.share_token = p_token
     and p.share_enabled;

  if not found then
    return null;
  end if;

  if v_show_notes then
    return jsonb_build_object('title', v_title, 'doc', v_doc, 'show_notes', true);
  end if;

  return jsonb_build_object(
    'title', v_title,
    'doc', jsonb_set(v_doc, '{objects}', coalesce((
      select jsonb_agg(
               case
                 when o.obj ? 'guests' then jsonb_set(o.obj, '{guests}', coalesce((
                   select jsonb_agg(g.guest - 'note' order by g.ord)
                     from jsonb_array_elements(o.obj -> 'guests') with ordinality as g (guest, ord)
                 ), '[]'::jsonb))
                 else o.obj
               end
               order by o.ord)
        from jsonb_array_elements(v_doc -> 'objects') with ordinality as o (obj, ord)
    ), '[]'::jsonb)),
    'show_notes', false
  );
end;
$$;

revoke all on function public.get_shared_pattern(text) from public;
grant execute on function public.get_shared_pattern(text) to anon, authenticated;
