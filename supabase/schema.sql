-- Face Attendance schema (idempotent). The old Crowd Radar tables are left untouched.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student',
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists roll_no text;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student','teacher','admin'));

-- new users get a profile (always a student; an admin promotes teachers)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- course category (theory or lab) and room, shown on every course card
alter table public.courses add column if not exists kind text not null default 'theory';
alter table public.courses drop constraint if exists courses_kind_check;
alter table public.courses add constraint courses_kind_check check (kind in ('theory','lab'));
alter table public.courses add column if not exists room text;
update public.courses set kind = 'lab' where name ilike '%lab%' and kind = 'theory';

-- department settings: one row per setting, everyone signed in can read, only an admin can change
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(key, value) values
  ('late_after_minutes', '15'::jsonb), ('pass_mark', '75'::jsonb), ('require_blink', 'false'::jsonb)
on conflict (key) do nothing;
alter table public.app_settings enable row level security;
drop policy if exists "settings read" on public.app_settings;
create policy "settings read" on public.app_settings for select using (auth.uid() is not null);
drop policy if exists "settings admin write" on public.app_settings;
create policy "settings admin write" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());
create or replace function public.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default);
$$;

create table if not exists public.enrollments (
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (course_id, student_id)
);
create index if not exists enrollments_student_idx on public.enrollments(student_id);

-- 3 face descriptors (128 numbers each). Never a photo.
create table if not exists public.face_templates (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  descriptors jsonb not null,
  consent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '60 minutes',
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz
);
create index if not exists class_sessions_course_idx on public.class_sessions(course_id, starts_at desc);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('present','late','absent')),
  marked_at timestamptz not null default now(),
  method text not null default 'face' check (method in ('face','manual','auto')),
  confidence numeric,
  note text,
  unique (session_id, student_id)
);
create index if not exists attendance_student_idx on public.attendance(student_id);

-- helpers (security definer so policies never recurse)
create or replace function public.teaches(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.courses where id = p_course and teacher_id = auth.uid());
$$;
create or replace function public.enrolled_in(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.enrollments where course_id = p_course and student_id = auth.uid());
$$;
create or replace function public.teacher_sees_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.enrollments e join public.courses c on c.id = e.course_id
    where e.student_id = p_student and c.teacher_id = auth.uid());
$$;
create or replace function public.session_course(p_session uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select course_id from public.class_sessions where id = p_session;
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.enrollments enable row level security;
alter table public.face_templates enable row level security;
alter table public.class_sessions enable row level security;
alter table public.attendance enable row level security;

drop policy if exists "profiles self read" on public.profiles;
create policy "profiles self read" on public.profiles for select
  using (id = auth.uid() or public.is_admin() or public.teacher_sees_student(id));

drop policy if exists "courses read" on public.courses;
create policy "courses read" on public.courses for select
  using (public.is_admin() or teacher_id = auth.uid() or public.enrolled_in(id));
drop policy if exists "courses admin write" on public.courses;
create policy "courses admin write" on public.courses for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "enrollments read" on public.enrollments;
create policy "enrollments read" on public.enrollments for select
  using (public.is_admin() or student_id = auth.uid() or public.teaches(course_id));
drop policy if exists "enrollments admin write" on public.enrollments;
create policy "enrollments admin write" on public.enrollments for all using (public.is_admin()) with check (public.is_admin());

-- a student manages only their own face data; nobody else can read descriptors directly
drop policy if exists "face own read" on public.face_templates;
create policy "face own read" on public.face_templates for select using (student_id = auth.uid());
drop policy if exists "face own insert" on public.face_templates;
create policy "face own insert" on public.face_templates for insert with check (student_id = auth.uid());
drop policy if exists "face own update" on public.face_templates;
create policy "face own update" on public.face_templates for update using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "face own delete" on public.face_templates;
create policy "face own delete" on public.face_templates for delete using (student_id = auth.uid() or public.is_admin());

drop policy if exists "sessions read" on public.class_sessions;
create policy "sessions read" on public.class_sessions for select
  using (public.is_admin() or public.teaches(course_id) or public.enrolled_in(course_id));
drop policy if exists "sessions teacher insert" on public.class_sessions;
create policy "sessions teacher insert" on public.class_sessions for insert with check (public.teaches(course_id) or public.is_admin());

drop policy if exists "attendance read" on public.attendance;
create policy "attendance read" on public.attendance for select
  using (student_id = auth.uid() or public.is_admin() or public.teaches(public.session_course(session_id)));
-- no insert/update/delete policies: everything goes through the functions below

-- Face gallery for one course: only its teacher (or an admin) can fetch it.
create or replace function public.course_face_gallery(p_course uuid)
returns table(student_id uuid, full_name text, descriptors jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.teaches(p_course) or public.is_admin()) then raise exception 'not allowed'; end if;
  return query
    select e.student_id, p.full_name, f.descriptors
    from public.enrollments e
    join public.profiles p on p.id = e.student_id
    join public.face_templates f on f.student_id = e.student_id
    where e.course_id = p_course;
end $$;

-- Mark one student. Face marks need an open class; manual marks (teacher override) work any time.
create or replace function public.mark_attendance(
  p_session uuid, p_student uuid, p_method text default 'face',
  p_status text default null, p_confidence numeric default null, p_note text default null)
returns text
language plpgsql security definer set search_path = public as $$
declare s record; v_status text; v_rows int;
begin
  select * into s from public.class_sessions where id = p_session;
  if not found then raise exception 'no such class'; end if;
  if not (public.teaches(s.course_id) or public.is_admin()) then raise exception 'not allowed'; end if;
  if not exists(select 1 from public.enrollments where course_id = s.course_id and student_id = p_student) then
    raise exception 'student is not enrolled in this course';
  end if;

  if p_method = 'manual' then
    if p_status not in ('present','late','absent') then raise exception 'bad status'; end if;
    insert into public.attendance(session_id, student_id, status, method, note)
    values (p_session, p_student, p_status, 'manual', p_note)
    on conflict (session_id, student_id)
    do update set status = excluded.status, method = 'manual', note = excluded.note, marked_at = now();
    return p_status;
  end if;

  if s.status <> 'open' then raise exception 'class is closed'; end if;
  v_status := case when now() > s.starts_at + make_interval(mins => public.setting_int('late_after_minutes', 15)) then 'late' else 'present' end;
  insert into public.attendance(session_id, student_id, status, method, confidence)
  values (p_session, p_student, v_status, 'face', p_confidence)
  on conflict (session_id, student_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'already'; end if;
  return v_status;
end $$;

-- Close a class: every enrolled student who was not scanned becomes absent.
create or replace function public.close_session(p_session uuid) returns int
language plpgsql security definer set search_path = public as $$
declare s record; n int;
begin
  select * into s from public.class_sessions where id = p_session;
  if not found then raise exception 'no such class'; end if;
  if not (public.teaches(s.course_id) or public.is_admin()) then raise exception 'not allowed'; end if;
  insert into public.attendance(session_id, student_id, status, method)
  select p_session, e.student_id, 'absent', 'auto'
  from public.enrollments e where e.course_id = s.course_id
  on conflict (session_id, student_id) do nothing;
  get diagnostics n = row_count;
  update public.class_sessions set status = 'closed', closed_at = coalesce(closed_at, now()) where id = p_session;
  return n;
end $$;

-- Classes nobody closed: once past their end time, close them and mark the rest absent.
create or replace function public.close_overdue_sessions() returns int
language plpgsql security definer set search_path = public as $$
declare r record; total int := 0; n int;
begin
  for r in select id, course_id from public.class_sessions where status = 'open' and ends_at < now() loop
    insert into public.attendance(session_id, student_id, status, method)
    select r.id, e.student_id, 'absent', 'auto' from public.enrollments e where e.course_id = r.course_id
    on conflict (session_id, student_id) do nothing;
    get diagnostics n = row_count;
    total := total + n;
    update public.class_sessions set status = 'closed', closed_at = now() where id = r.id;
  end loop;
  return total;
end $$;

revoke execute on function public.course_face_gallery(uuid) from public, anon;
revoke execute on function public.mark_attendance(uuid, uuid, text, text, numeric, text) from public, anon;
revoke execute on function public.close_session(uuid) from public, anon;
grant execute on function public.course_face_gallery(uuid) to authenticated;
grant execute on function public.mark_attendance(uuid, uuid, text, text, numeric, text) to authenticated;
grant execute on function public.close_session(uuid) to authenticated;
grant execute on function public.close_overdue_sessions() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.attendance;
exception when duplicate_object then null; end $$;

-- Who has enrolled a face (ids only, never the descriptors). Admins only.
create or replace function public.enrolled_faces() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select student_id from public.face_templates;
end $$;
revoke execute on function public.enrolled_faces() from public, anon;
grant execute on function public.enrolled_faces() to authenticated;

-- ---------------------------------------------------------------------------
-- Phase 2: weekly timetable and hands-free classes
-- ---------------------------------------------------------------------------
create table if not exists public.course_slots (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  minutes int not null default 60 check (minutes between 10 and 300)
);
create index if not exists course_slots_course_idx on public.course_slots(course_id);
alter table public.course_slots enable row level security;
drop policy if exists "slots read" on public.course_slots;
create policy "slots read" on public.course_slots for select using (public.is_admin() or public.teaches(course_id));
drop policy if exists "slots admin write" on public.course_slots;
create policy "slots admin write" on public.course_slots for all using (public.is_admin()) with check (public.is_admin());

alter table public.class_sessions add column if not exists slot_id uuid references public.course_slots(id) on delete set null;
alter table public.class_sessions add column if not exists auto boolean not null default false;
alter table public.class_sessions add column if not exists day date;
create unique index if not exists class_sessions_slot_day_key on public.class_sessions(slot_id, day) where slot_id is not null;

create unique index if not exists profiles_roll_no_key on public.profiles(roll_no) where roll_no is not null;

-- Every person gets a short unique ID code (FA-00001, FA-00002, ...), shown on the welcome screen and in reports.
create sequence if not exists public.student_code_seq start 1;
alter table public.profiles add column if not exists student_code text;
create unique index if not exists profiles_student_code_key on public.profiles(student_code);
create or replace function public.assign_student_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.student_code is null then new.student_code := 'FA-' || lpad(nextval('public.student_code_seq')::text, 5, '0'); end if;
  return new;
end $$;
drop trigger if exists profiles_student_code on public.profiles;
create trigger profiles_student_code before insert on public.profiles
  for each row execute function public.assign_student_code();
update public.profiles set student_code = 'FA-' || lpad(nextval('public.student_code_seq')::text, 5, '0') where student_code is null;

-- Every face the classroom camera should know: students on any course the caller teaches (all students for an admin).
-- Recognition must work even when no class is running, so this is not tied to one class.
create or replace function public.my_face_gallery()
returns table(student_id uuid, full_name text, descriptors jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  return query
    select f.student_id, p.full_name, f.descriptors
    from public.face_templates f join public.profiles p on p.id = f.student_id
    where public.is_admin() or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.student_id = f.student_id and c.teacher_id = auth.uid());
end $$;
revoke execute on function public.my_face_gallery() from public, anon;
grant execute on function public.my_face_gallery() to authenticated;

-- When each of the caller's students registered their face and agreed to it (no face data).
create or replace function public.my_face_info() returns table(student_id uuid, consent_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  return query
    select f.student_id, f.consent_at, f.updated_at from public.face_templates f
    where public.is_admin() or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.student_id = f.student_id and c.teacher_id = auth.uid());
end $$;
revoke execute on function public.my_face_info() from public, anon;
grant execute on function public.my_face_info() to authenticated;

-- Which of the caller's students have a registered face (ids only, never the face data).
create or replace function public.my_face_ids() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  return query
    select f.student_id from public.face_templates f
    where public.is_admin() or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.student_id = f.student_id and c.teacher_id = auth.uid());
end $$;
revoke execute on function public.my_face_ids() from public, anon;
grant execute on function public.my_face_ids() to authenticated;

-- Called by the classroom screen every minute. Closes finished classes (absent for the rest) and opens
-- the class whose timetable slot is running now (from 10 minutes before the start). Only for courses the caller teaches.
create or replace function public.sync_sessions() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; n int := 0;
  local_now timestamp := now() at time zone 'Asia/Karachi';
  v_day date := (now() at time zone 'Asia/Karachi')::date;
  v_start timestamptz;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  perform public.close_overdue_sessions();
  for r in
    select s.id, s.course_id, s.start_time, s.minutes
    from public.course_slots s join public.courses c on c.id = s.course_id
    where s.weekday = extract(dow from local_now)::int and (public.is_admin() or c.teacher_id = auth.uid())
  loop
    v_start := (v_day + r.start_time) at time zone 'Asia/Karachi';
    if now() >= v_start - interval '10 minutes' and now() < v_start + make_interval(mins => r.minutes) then
      insert into public.class_sessions(course_id, starts_at, ends_at, slot_id, auto, day)
      values (r.course_id, v_start, v_start + make_interval(mins => r.minutes), r.id, true, v_day)
      on conflict (slot_id, day) where slot_id is not null do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.sync_sessions() from public, anon;
grant execute on function public.sync_sessions() to authenticated;

-- Teachers can create and manage their own courses (and their timetable), so a new teacher account can start
-- registering students straight away. They still cannot touch anyone else's course.
drop policy if exists "courses teacher insert" on public.courses;
create policy "courses teacher insert" on public.courses for insert
  with check (teacher_id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and role in ('teacher','admin')));
drop policy if exists "courses teacher update" on public.courses;
create policy "courses teacher update" on public.courses for update
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
drop policy if exists "slots teacher write" on public.course_slots;
create policy "slots teacher write" on public.course_slots for all
  using (public.teaches(course_id)) with check (public.teaches(course_id));
