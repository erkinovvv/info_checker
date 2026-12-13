begin;

create schema pilot_private;
revoke all on schema pilot_private from public, anon, authenticated, service_role;

-- A ticket becomes the report. No separate check/consume/insert race.
create table pilot_private.visits (
  place_id text not null check (place_id in ('A', 'B')),
  group_id uuid not null,
  source_id uuid not null unique default gen_random_uuid(),
  code_hash bytea unique,
  expires_at timestamptz not null,
  observed_at timestamptz,
  status text check (status in ('open', 'closed')),
  review text not null default '' check (char_length(review) <= 240),
  primary key (place_id, group_id),
  check ((code_hash is not null and observed_at is null and status is null)
      or (code_hash is null and observed_at is not null and status is not null))
);
alter table pilot_private.visits enable row level security;
revoke all on pilot_private.visits from public, anon, authenticated, service_role;
create index visits_recent on pilot_private.visits (place_id, observed_at desc)
  where observed_at is not null;

-- Owner only. Same anonymous group ticket can be reissued only after unused expiry.
create function pilot_private.issue_code(p_place_id text, p_group_id uuid)
returns text language plpgsql set search_path = '' as $$
declare
  code text := right(replace(gen_random_uuid()::text, '-', ''), 16);
begin
  insert into pilot_private.visits as v (place_id, group_id, code_hash, expires_at)
  values (p_place_id, p_group_id, sha256(convert_to(code, 'UTF8')), clock_timestamp() + interval '15 minutes')
  on conflict (place_id, group_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at
    where v.observed_at is null and v.expires_at <= clock_timestamp();
  if not found then
    raise exception 'Ticket already issued';
  end if;
  return code;
end;
$$;
revoke all on function pilot_private.issue_code(text, uuid) from public, anon, authenticated, service_role;

create function public.pilot_submit(p_place_id text, p_code text, p_status text, p_text text default '')
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  note text := btrim(coalesce(p_text, ''));
begin
  if p_status is null or p_status not in ('open', 'closed')
     or p_code is null or p_code !~ '^[0-9a-f]{16}$'
     or char_length(note) > 240
     or note ~* '[[:cntrl:]@<>]|https?://|www\.|[0-9a-f]{16}|([0-9][ .()+-]*){6}' then
    return false;
  end if;

  update pilot_private.visits
     set observed_at = clock_timestamp(), status = p_status, review = note, code_hash = null
   where place_id = p_place_id and code_hash = sha256(convert_to(p_code, 'UTF8'))
     and observed_at is null and expires_at > clock_timestamp();
  return found;
end;
$$;

create function public.pilot_list(p_place_id text)
returns table ("sourceId" uuid, "at" timestamptz, "serverAt" timestamptz, status text, verified boolean, "text" text)
language sql stable security definer set search_path = '' set timezone = 'UTC' as $$
  select v.source_id, v.observed_at, statement_timestamp(), v.status, true, v.review
    from pilot_private.visits v
   where v.place_id = p_place_id
     and v.observed_at between statement_timestamp() - interval '120 minutes' and statement_timestamp()
   order by v.observed_at desc, v.source_id;
$$;

revoke all on function public.pilot_submit(text, text, text, text), public.pilot_list(text)
  from public, anon, authenticated, service_role;
grant execute on function public.pilot_submit(text, text, text, text), public.pilot_list(text) to anon;
notify pgrst, 'reload schema';
commit;
