-- Live Classroom Buzzer Platform — Supabase Schema, RLS, Realtime & RPCs
-- Applied to project: live-classroom-buzzer (orlamjpjqkymmhfjurho)

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.rooms (
  code text primary key check (code ~ '^[A-Z0-9]{4}$'),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Untitled room',
  mode text not null check (mode in ('individual', 'team')),
  status text not null default 'lobby' check (status in ('lobby', 'live', 'ended')),
  round integer not null default 0,
  question integer not null default 0,
  round_active boolean not null default false,
  buzzer text not null default 'locked' check (buzzer in ('locked', 'open', 'won')),
  winner_id text,
  winner_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  room_code text not null references public.rooms (code) on delete cascade,
  name text not null,
  score integer not null default 0,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  online boolean not null default true,
  flagged boolean not null default false,
  removed boolean not null default false,
  disqualified boolean not null default false
);

create index if not exists participants_room_code_idx
  on public.participants (room_code);

create unique index if not exists participants_active_name_uidx
  on public.participants (room_code, lower(name))
  where removed = false;

create table if not exists public.room_events (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  room_code text not null references public.rooms (code) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (
    kind in (
      'join', 'leave', 'reconnect', 'violation', 'buzz', 'win',
      'late', 'score', 'remove', 'dq', 'round', 'system'
    )
  ),
  pid text,
  name text,
  detail text not null,
  vtype text check (vtype in ('tab_hidden', 'window_blur', 'fullscreen_exit', 'offline')),
  ack boolean default false
);

create index if not exists room_events_room_at_idx
  on public.room_events (room_code, at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------

alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.room_events enable row level security;

drop policy if exists "rooms_select_public" on public.rooms;
create policy "rooms_select_public"
  on public.rooms for select
  using (true);

drop policy if exists "rooms_insert_owner" on public.rooms;
create policy "rooms_insert_owner"
  on public.rooms for insert
  to authenticated
  with check (
    owner_id = auth.uid()
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'sujalvende@gmail.com'
  );

drop policy if exists "rooms_update_owner" on public.rooms;
create policy "rooms_update_owner"
  on public.rooms for update
  to authenticated
  using (
    owner_id = auth.uid()
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'sujalvende@gmail.com'
  )
  with check (
    owner_id = auth.uid()
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'sujalvende@gmail.com'
  );

drop policy if exists "rooms_delete_owner" on public.rooms;
create policy "rooms_delete_owner"
  on public.rooms for delete
  to authenticated
  using (
    owner_id = auth.uid()
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'sujalvende@gmail.com'
  );

drop policy if exists "participants_select_public" on public.participants;
create policy "participants_select_public"
  on public.participants for select
  using (true);

drop policy if exists "participants_modify_owner" on public.participants;
create policy "participants_modify_owner"
  on public.participants for all
  to authenticated
  using (
    exists (
      select 1 from public.rooms r
      where r.code = participants.room_code and r.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.rooms r
      where r.code = participants.room_code and r.owner_id = auth.uid()
    )
  );

drop policy if exists "room_events_owner_all" on public.room_events;
create policy "room_events_owner_all"
  on public.room_events for all
  to authenticated
  using (
    exists (
      select 1 from public.rooms r
      where r.code = room_events.room_code and r.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.rooms r
      where r.code = room_events.room_code and r.owner_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Internal event logging helper (private schema, not exposed via API)
-- ---------------------------------------------------------------------------

create schema if not exists private;

create or replace function private.is_host() returns boolean
language sql
stable
security definer
set search_path = auth, public
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'sujalvende@gmail.com'
  );
$$;

create or replace function private.log_room_event(
  p_room_code text,
  p_kind text,
  p_detail text,
  p_pid text default null,
  p_name text default null,
  p_vtype text default null,
  p_ack boolean default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.room_events (room_code, kind, pid, name, detail, vtype, ack)
  values (upper(p_room_code), p_kind, p_pid, p_name, p_detail, p_vtype, p_ack);
end;
$$;

-- ---------------------------------------------------------------------------
-- Room Creation (authenticated host)
-- ---------------------------------------------------------------------------

create or replace function public.create_room(
  p_name text,
  p_mode text
) returns text
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_uid uuid := auth.uid();
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_clean_name text := coalesce(nullif(btrim(p_name), ''), 'Untitled room');
  i integer;
begin
  if v_uid is null or not private.is_host() then
    raise exception 'Forbidden: only the authorized host can create rooms';
  end if;
  if p_mode not in ('individual', 'team') then
    raise exception 'Invalid mode';
  end if;

  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;

  insert into public.rooms (code, owner_id, name, mode)
  values (v_code, v_uid, left(v_clean_name, 80), p_mode);

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Student RPCs (server-authoritative timestamps and concurrency control)
-- ---------------------------------------------------------------------------

create or replace function public.join_room(
  p_room_code text,
  p_name text
) returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(btrim(p_room_code));
  v_clean text := left(btrim(coalesce(p_name, '')), 24);
  v_room public.rooms%rowtype;
  v_pid text;
begin
  if v_clean = '' then
    return jsonb_build_object('error', 'Enter a name');
  end if;

  select * into v_room from public.rooms where code = v_code for update;
  if not found then
    return jsonb_build_object('error', 'Room not found');
  end if;
  if v_room.status = 'ended' then
    return jsonb_build_object('error', 'This competition has ended');
  end if;

  if exists (
    select 1 from public.participants
    where room_code = v_code and removed = false and lower(name) = lower(v_clean)
  ) then
    return jsonb_build_object('error', 'That name is already taken');
  end if;

  insert into public.participants (room_code, name)
  values (v_code, v_clean)
  returning id into v_pid;

  perform private.log_room_event(v_code, 'join', v_clean || ' joined', v_pid, v_clean);
  return jsonb_build_object('id', v_pid);
end;
$$;

create or replace function public.heartbeat_participant(
  p_room_code text,
  p_participant_id text
) returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_p public.participants%rowtype;
begin
  select * into v_p
  from public.participants
  where id = p_participant_id and room_code = v_code
  for update;

  if not found or v_p.removed then
    return;
  end if;

  update public.participants
  set last_seen = now(),
      online = true
  where id = v_p.id;

  if not v_p.online then
    perform private.log_room_event(v_code, 'reconnect', 'Reconnected', v_p.id, v_p.name);
  end if;
end;
$$;

create or replace function public.leave_participant(
  p_room_code text,
  p_participant_id text
) returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_p public.participants%rowtype;
begin
  select * into v_p
  from public.participants
  where id = p_participant_id and room_code = v_code
  for update;

  if not found or v_p.removed or not v_p.online then
    return;
  end if;

  update public.participants
  set online = false
  where id = v_p.id;

  perform private.log_room_event(v_code, 'leave', 'Left the page / closed', v_p.id, v_p.name);
end;
$$;

create or replace function public.report_signal(
  p_room_code text,
  p_participant_id text,
  p_signal text
) returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_p public.participants%rowtype;
  v_label text;
begin
  select * into v_p
  from public.participants
  where id = p_participant_id and room_code = v_code
  for update;

  if not found or v_p.removed then
    return;
  end if;

  if p_signal = 'back' then
    perform private.log_room_event(v_code, 'reconnect', 'Returned to the page', v_p.id, v_p.name);
    return;
  elsif p_signal = 'online' then
    perform private.log_room_event(v_code, 'reconnect', 'Internet reconnected', v_p.id, v_p.name);
    return;
  end if;

  v_label := case p_signal
    when 'tab_hidden' then 'Switched tab / left the page'
    when 'window_blur' then 'Window lost focus'
    when 'fullscreen_exit' then 'Exited fullscreen'
    when 'offline' then 'Internet disconnected'
    else null
  end;

  if v_label is null then
    return;
  end if;

  update public.participants set flagged = true where id = v_p.id;
  perform private.log_room_event(v_code, 'violation', v_label, v_p.id, v_p.name, p_signal, false);
end;
$$;

create or replace function public.buzz_in(
  p_room_code text,
  p_participant_id text
) returns text
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_room public.rooms%rowtype;
  v_p public.participants%rowtype;
begin
  select * into v_room from public.rooms where code = v_code for update;
  if not found then
    return 'locked';
  end if;

  select * into v_p
  from public.participants
  where id = p_participant_id and room_code = v_code;

  if not found or v_p.removed or v_p.disqualified then
    return 'blocked';
  end if;

  if v_room.status <> 'live' or not v_room.round_active or v_room.buzzer = 'locked' then
    return 'locked';
  end if;

  if v_room.buzzer = 'won' then
    perform private.log_room_event(v_code, 'late', 'Pressed too late', v_p.id, v_p.name);
    return 'late';
  end if;

  update public.rooms
  set buzzer = 'won',
      winner_id = v_p.id,
      winner_at = now()
  where code = v_code;

  perform private.log_room_event(v_code, 'win', 'Buzzed first', v_p.id, v_p.name);
  return 'won';
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPCs (verified against rooms.owner_id = auth.uid())
-- ---------------------------------------------------------------------------

create or replace function public.sweep_room(
  p_room_code text
) returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_room public.rooms%rowtype;
  v_p record;
begin
  select * into v_room from public.rooms where code = v_code;
  if not found or not private.is_host() or v_room.owner_id <> auth.uid() then
    return;
  end if;

  for v_p in
    update public.participants
    set online = false
    where room_code = v_code
      and online = true
      and removed = false
      and last_seen < now() - interval '15 seconds'
    returning id, name
  loop
    perform private.log_room_event(v_code, 'leave', 'Connection lost (no heartbeat)', v_p.id, v_p.name);
  end loop;
end;
$$;

create or replace function public.admin_room_action(
  p_room_code text,
  p_action text,
  p_participant_id text default null,
  p_delta integer default 0,
  p_flag boolean default true,
  p_event_id text default null
) returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_code text := upper(p_room_code);
  v_room public.rooms%rowtype;
  v_p public.participants%rowtype;
  v_ev public.room_events%rowtype;
  v_new_score integer;
begin
  select * into v_room from public.rooms where code = v_code for update;
  if not found or not private.is_host() or v_room.owner_id <> auth.uid() then
    raise exception 'Forbidden';
  end if;

  if p_action = 'start_competition' then
    update public.rooms
    set status = 'live', round = 0, question = 0, round_active = false,
        buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'system', 'Competition started');

  elsif p_action = 'end_competition' then
    update public.rooms
    set status = 'ended', round_active = false,
        buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'system', 'Competition ended');

  elsif p_action = 'start_round' then
    update public.rooms
    set round = round + 1, question = 1, round_active = true,
        buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'round', 'Round ' || (v_room.round + 1) || ' started');

  elsif p_action = 'end_round' then
    update public.rooms
    set round_active = false,
        buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'round', 'Round ' || v_room.round || ' ended');

  elsif p_action = 'next_question' then
    update public.rooms
    set question = question + 1,
        buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'round', 'Question ' || (v_room.question + 1));

  elsif p_action = 'enable_buzzer' then
    if v_room.round_active and v_room.buzzer = 'locked' then
      update public.rooms set buzzer = 'open' where code = v_code;
      perform private.log_room_event(v_code, 'system', 'Buzzer enabled');
    end if;

  elsif p_action = 'disable_buzzer' then
    if v_room.buzzer = 'open' then
      update public.rooms set buzzer = 'locked' where code = v_code;
      perform private.log_room_event(v_code, 'system', 'Buzzer disabled');
    end if;

  elsif p_action = 'reset_buzzer' then
    update public.rooms
    set buzzer = 'locked', winner_id = null, winner_at = null
    where code = v_code;
    perform private.log_room_event(v_code, 'system', 'Buzzer reset');

  elsif p_action = 'score' then
    select * into v_p from public.participants where id = p_participant_id and room_code = v_code for update;
    if found then
      v_new_score := v_p.score + p_delta;
      update public.participants set score = v_new_score where id = v_p.id;
      perform private.log_room_event(
        v_code,
        'score',
        (case when p_delta > 0 then '+' else '' end) || p_delta || ' point' ||
        (case when abs(p_delta) > 1 then 's' else '' end) || ' (total ' || v_new_score || ')',
        v_p.id,
        v_p.name
      );
    end if;

  elsif p_action = 'remove' then
    select * into v_p from public.participants where id = p_participant_id and room_code = v_code for update;
    if found then
      update public.participants set removed = true, flagged = false where id = v_p.id;
      if v_room.winner_id = v_p.id then
        update public.rooms set buzzer = 'locked', winner_id = null, winner_at = null where code = v_code;
      end if;
      perform private.log_room_event(v_code, 'remove', 'Removed by admin', v_p.id, v_p.name);
    end if;

  elsif p_action = 'disqualify' then
    select * into v_p from public.participants where id = p_participant_id and room_code = v_code for update;
    if found then
      update public.participants set disqualified = p_flag, flagged = false where id = v_p.id;
      if p_flag and v_room.winner_id = v_p.id then
        update public.rooms set buzzer = 'locked', winner_id = null, winner_at = null where code = v_code;
      end if;
      perform private.log_room_event(
        v_code,
        'dq',
        case when p_flag then 'Disqualified by admin' else 'Reinstated by admin' end,
        v_p.id,
        v_p.name
      );
    end if;

  elsif p_action = 'ack' then
    select * into v_ev from public.room_events where id = p_event_id and room_code = v_code for update;
    if found then
      update public.room_events set ack = true where id = v_ev.id;
      if v_ev.pid is not null and not exists (
        select 1 from public.room_events
        where room_code = v_code and pid = v_ev.pid and kind = 'violation' and coalesce(ack, false) = false
      ) then
        update public.participants set flagged = false where id = v_ev.pid;
      end if;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions & Realtime
-- ---------------------------------------------------------------------------

revoke execute on function public.create_room(text, text) from public, anon;
revoke execute on function public.sweep_room(text) from public, anon;
revoke execute on function public.admin_room_action(text, text, text, integer, boolean, text) from public, anon;

grant execute on function public.create_room(text, text) to authenticated;
grant execute on function public.sweep_room(text) to authenticated;
grant execute on function public.admin_room_action(text, text, text, integer, boolean, text) to authenticated;

grant execute on function public.join_room(text, text) to anon, authenticated;
grant execute on function public.heartbeat_participant(text, text) to anon, authenticated;
grant execute on function public.leave_participant(text, text) to anon, authenticated;
grant execute on function public.report_signal(text, text, text) to anon, authenticated;
grant execute on function public.buzz_in(text, text) to anon, authenticated;

alter table public.rooms replica identity full;
alter table public.participants replica identity full;
alter table public.room_events replica identity full;

alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.participants;
alter publication supabase_realtime add table public.room_events;
