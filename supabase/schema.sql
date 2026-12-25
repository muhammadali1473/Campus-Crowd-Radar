-- Campus Crowd Radar schema (idempotent)

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.spots (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null,
  description text,
  capacity int not null check (capacity > 0),
  map_x numeric not null default 50,  -- % position on campus map
  map_y numeric not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- real-world position on the map (set by an admin; seed.sql gives a rough start)
alter table public.spots add column if not exists lat numeric;
alter table public.spots add column if not exists lng numeric;

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references public.spots(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  is_sim boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '45 minutes',
  left_at timestamptz
);
create index if not exists checkins_spot_idx on public.checkins(spot_id, created_at);
create index if not exists checkins_user_idx on public.checkins(user_id) where left_at is null;
-- one active check-in per real user
create unique index if not exists checkins_one_active_per_user
  on public.checkins(user_id) where left_at is null and user_id is not null;

-- live occupancy per spot
create or replace view public.spot_occupancy as
select s.id as spot_id,
       count(c.id)::int as current_count
from public.spots s
left join public.checkins c
  on c.spot_id = s.id and c.left_at is null and c.expires_at > now()
group by s.id;

-- new users get a profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.spots enable row level security;
alter table public.checkins enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists "spots public read" on public.spots;
create policy "spots public read" on public.spots for select using (true);
drop policy if exists "spots admin write" on public.spots;
create policy "spots admin write" on public.spots for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "checkins public read" on public.checkins;
create policy "checkins public read" on public.checkins for select using (true);
drop policy if exists "checkins own insert" on public.checkins;
create policy "checkins own insert" on public.checkins for insert with check (user_id = auth.uid() and is_sim = false);
drop policy if exists "checkins own update" on public.checkins;
create policy "checkins own update" on public.checkins for update using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.spot_occupancy to anon, authenticated;

-- realtime on checkins
do $$ begin
  alter publication supabase_realtime add table public.checkins;
exception when duplicate_object then null; end $$;

-- spots are loaded from supabase/seed.sql


-- average people per hour per spot, last 14 days, in campus local time
create or replace function public.hourly_profile(tz text default 'Asia/Karachi')
returns table(spot_id uuid, dow int, hour int, avg_count numeric)
language sql stable as $$
  with hrs as (
    select generate_series(date_trunc('hour', now() - interval '14 days'), date_trunc('hour', now()), interval '1 hour') as h
  ), per_hour as (
    select s.id as spot_id, hrs.h,
           count(c.id) as cnt
    from public.spots s
    cross join hrs
    left join public.checkins c
      on c.spot_id = s.id
     and c.created_at < hrs.h + interval '1 hour'
     and coalesce(c.left_at, least(c.expires_at, now())) > hrs.h
    group by s.id, hrs.h
  )
  select spot_id,
         extract(dow from h at time zone tz)::int,
         extract(hour from h at time zone tz)::int,
         round(avg(cnt), 1)
  from per_hour
  group by 1, 2, 3;
$$;
grant execute on function public.hourly_profile(text) to anon, authenticated;

-- ===== v2: favourites, student crowd reports, Urdu names =====
alter table public.spots add column if not exists name_ur text;


create table if not exists public.favourites (
  user_id uuid not null references auth.users(id) on delete cascade,
  spot_id uuid not null references public.spots(id) on delete cascade,
  primary key (user_id, spot_id)
);
alter table public.favourites enable row level security;
drop policy if exists "fav own" on public.favourites;
create policy "fav own" on public.favourites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.crowd_reports (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references public.spots(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('busier','quieter')),
  created_at timestamptz not null default now()
);
create index if not exists crowd_reports_recent on public.crowd_reports(spot_id, created_at);
alter table public.crowd_reports enable row level security;
drop policy if exists "reports public read" on public.crowd_reports;
create policy "reports public read" on public.crowd_reports for select using (true);
-- no direct insert policy: reports go through submit_report() so the rate limit can't be bypassed

create or replace function public.submit_report(p_spot uuid, p_kind text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'signin'; end if;
  if p_kind not in ('busier','quieter') then return 'invalid'; end if;
  if exists (select 1 from crowd_reports where user_id = auth.uid() and spot_id = p_spot and created_at > now() - interval '10 minutes') then
    return 'too_soon';
  end if;
  insert into crowd_reports(spot_id, user_id, kind) values (p_spot, auth.uid(), p_kind);
  return 'ok';
end $$;
grant execute on function public.submit_report(uuid, text) to authenticated;

-- net student correction per spot over the last 15 minutes (+1 busier, -1 quieter)
create or replace view public.spot_report_net as
select s.id as spot_id,
       coalesce(sum(case r.kind when 'busier' then 1 when 'quieter' then -1 else 0 end), 0)::int as net
from public.spots s
left join public.crowd_reports r on r.spot_id = s.id and r.created_at > now() - interval '15 minutes'
group by s.id;
grant select on public.spot_report_net to anon, authenticated;

do $$ begin
  alter publication supabase_realtime add table public.crowd_reports;
exception when duplicate_object then null; end $$;

revoke execute on function public.submit_report(uuid, text) from public, anon;
grant execute on function public.submit_report(uuid, text) to authenticated;
