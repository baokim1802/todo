-- To-do: the tables, in Supabase (Postgres).
--
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run again: tables and columns are only added if missing, and policies are replaced.
-- It never removes your data. Every name starts with todo, so it can share a project with other apps.
--
-- Your to-dos are stored as normal text. Row Level Security (RLS) lets each signed-in person see and
-- change only their own rows. Visitors who are not signed in get nothing.
--
-- Nothing is really deleted: is_deleted hides a row, so your other devices learn that it is gone.
-- The app empties its text at the same time.

-- ---------- tables ----------

create table if not exists public.todo_categories (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (char_length(name) <= 30),
  color      text not null,
  position   double precision not null,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, id)
);
create index if not exists todo_categories_changed on public.todo_categories (user_id, updated_at);
-- A color like #3f7fbf. Categories from older versions of the app have a name instead.
alter table public.todo_categories drop constraint if exists todo_categories_color_check;
alter table public.todo_categories add  constraint todo_categories_color_check check (color in ('red', 'peach', 'butter', 'green', 'sky', 'pink', 'cocoa', 'gray') or color ~ '^#[0-9a-f]{6}$');
-- The icon you chose, like cake. Empty: the app takes the one that goes with the name.
alter table public.todo_categories add column if not exists icon text;
alter table public.todo_categories drop constraint if exists todo_categories_icon;
alter table public.todo_categories add  constraint todo_categories_icon check (icon ~ '^[a-z]{1,20}$');
-- Everybody has the categories Birthday and Anniversary. Here is which of the two a row is. Empty: a category that you made yourself.
alter table public.todo_categories add column if not exists fixed text;
alter table public.todo_categories drop constraint if exists todo_categories_fixed_check;
alter table public.todo_categories add  constraint todo_categories_fixed_check check (fixed in ('birthday', 'anniversary'));
create unique index if not exists todo_categories_fixed on public.todo_categories (user_id, fixed);

-- One row per to-do. One that repeats is a single row too: its days are worked out from "day" and "repeat".
create table if not exists public.todo_tasks (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  text        text not null check (char_length(text) <= 300),
  note        text not null default '' check (char_length(note) <= 2000),
  day         date,                    -- empty: someday. For one that repeats: its first day
  time        text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  category_id uuid,
  position    double precision not null, -- the order in the list
  repeat      text check (repeat in ('day', 'weekday', 'week', 'month', 'year')),
  until       date,                    -- the last day of one that repeats
  done_on     date,                    -- the day you ticked it. One that repeats has its ticks in todo_marks
  is_deleted  boolean not null default false,
  updated_at  timestamptz not null default clock_timestamp(),
  unique (user_id, id),
  foreign key (user_id, category_id) references public.todo_categories (user_id, id),
  check (repeat is null or (day is not null and done_on is null))
);
create index if not exists todo_tasks_changed on public.todo_tasks (user_id, updated_at);

-- The weekdays of one that comes every week, from 0 for Sunday. Empty: the weekday of its first day.
alter table public.todo_tasks add column if not exists weekdays int[];
alter table public.todo_tasks drop constraint if exists todo_tasks_weekdays;
alter table public.todo_tasks add  constraint todo_tasks_weekdays check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]));

-- The dates of one that comes every month, from 1 to 31. Empty: the date of its first day.
alter table public.todo_tasks add column if not exists dates int[];
alter table public.todo_tasks drop constraint if exists todo_tasks_dates;
alter table public.todo_tasks add  constraint todo_tasks_dates check (dates is null or (cardinality(dates) between 1 and 31 and 1 <= all (dates) and 31 >= all (dates) and array_position(dates, null) is null));

-- 2 for one that comes every 2 days, weeks, months or years, counted from its first day. Empty: it comes each time.
alter table public.todo_tasks add column if not exists every int;
alter table public.todo_tasks drop constraint if exists todo_tasks_every;
alter table public.todo_tasks add  constraint todo_tasks_every check (every is null or (every between 1 and 99 and repeat is not null and repeat <> 'weekday'));

-- A time block of the day, like "Study, 15:30, 90 minutes", is a row here too. It has "minutes"; a to-do has none.
alter table public.todo_tasks add column if not exists minutes  int;  -- 0: a moment, like "Wake up"
alter table public.todo_tasks add column if not exists block_id uuid; -- the block that a to-do is in
alter table public.todo_tasks drop constraint if exists todo_tasks_minutes;
alter table public.todo_tasks add  constraint todo_tasks_minutes check (minutes is null or (minutes between 0 and 1440 and day is not null and time is not null and block_id is null));
alter table public.todo_tasks drop constraint if exists todo_tasks_block;
alter table public.todo_tasks add  constraint todo_tasks_block foreign key (user_id, block_id) references public.todo_tasks (user_id, id);

-- An event, like a birthday or the dentist, is a row here too. Without a time it is for the whole day.
alter table public.todo_tasks add column if not exists is_event boolean not null default false;
alter table public.todo_tasks drop constraint if exists todo_tasks_event;
alter table public.todo_tasks add  constraint todo_tasks_event check (not is_event or (day is not null and done_on is null and block_id is null and (time is null) = (minutes is null)));

-- True when the year of the first day of a yearly event is only the year it was added, and not the year it began, like the year of birth.
-- When the column is made, it is true for the yearly events that were added in the year of their first day or before it.
do $$ begin
  if not exists (select from information_schema.columns where table_schema = 'public' and table_name = 'todo_tasks' and column_name = 'no_year') then
    alter table public.todo_tasks add column no_year boolean not null default false;
    update public.todo_tasks set no_year = true where is_event and repeat = 'year' and every is null and extract(year from day) >= extract(year from updated_at);
  end if;
end $$;

-- A goal of a week or a month is a to-do with the first day of its week (a Monday) or its month. It can have a day as well.
alter table public.todo_tasks add column if not exists goal      text;
alter table public.todo_tasks add column if not exists goal_from date;
alter table public.todo_tasks drop constraint if exists todo_tasks_goal;
alter table public.todo_tasks add  constraint todo_tasks_goal check ((goal is null) = (goal_from is null) and (goal is null or (repeat is null and minutes is null and not is_event
  and ((goal = 'week' and extract(isodow from goal_from) = 1) or (goal = 'month' and extract(day from goal_from) = 1)))));

-- A challenge, like 31 days of yoga, is a to-do that repeats from "day" to "until", at most about 10 years, but not every year. It can have a link.
-- When the link is a playlist, each day has its own video, and first_video is the number of the video for the first day.
alter table public.todo_tasks add column if not exists is_challenge boolean not null default false;
alter table public.todo_tasks add column if not exists link         text    not null default '';
alter table public.todo_tasks add column if not exists first_video  int     not null default 1;
alter table public.todo_tasks drop constraint if exists todo_tasks_link;
alter table public.todo_tasks add  constraint todo_tasks_link check (link = '' or (is_challenge and link ~ '^https?://' and char_length(link) <= 2000));
alter table public.todo_tasks drop constraint if exists todo_tasks_first_video;
alter table public.todo_tasks add  constraint todo_tasks_first_video check (first_video between 1 and 5000);
alter table public.todo_tasks drop constraint if exists todo_tasks_challenge;
alter table public.todo_tasks add  constraint todo_tasks_challenge check (not is_challenge or (coalesce(repeat in ('day', 'weekday', 'week', 'month'), false) and until is not null and until between day and day + 3660 and minutes is null and not is_event));

-- The ids of the videos in the playlist of a challenge, in their order. The app finds them by itself.
-- When the column is made, the challenges count as changed, so every device gets them again with the new column.
do $$ begin
  if not exists (select from information_schema.columns where table_schema = 'public' and table_name = 'todo_tasks' and column_name = 'videos') then
    alter table public.todo_tasks add column videos text[] not null default '{}';
    update public.todo_tasks set is_challenge = true where is_challenge;
  end if;
end $$;
alter table public.todo_tasks drop constraint if exists todo_tasks_videos;
alter table public.todo_tasks add  constraint todo_tasks_videos check (videos = '{}' or (is_challenge and array_position(videos, null) is null and array_to_string(videos, ' ') ~ '^[A-Za-z0-9_-]{11}( [A-Za-z0-9_-]{11})*$'));

-- What happened to a repeating to-do on one of its days.
create table if not exists public.todo_marks (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  task_id    uuid not null,
  day        date not null,
  state      text not null check (state in ('open', 'done', 'skipped')),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (task_id, day),
  foreign key (user_id, task_id) references public.todo_tasks (user_id, id) on delete cascade
);
create index if not exists todo_marks_changed on public.todo_marks (user_id, updated_at);
-- A repeating block can have another time on one day. Empty: its usual time.
alter table public.todo_marks add column if not exists time    text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.todo_marks add column if not exists minutes int  check (minutes between 0 and 1440);

-- One row for each Pomodoro that was finished.
create table if not exists public.todo_pomodoros (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  day        date not null,
  minutes    int not null check (minutes between 1 and 1440),
  block_id   uuid,                    -- the block it was in
  task_id    uuid,                    -- the to-do it was for
  updated_at timestamptz not null default clock_timestamp(),
  foreign key (user_id, block_id) references public.todo_tasks (user_id, id),
  foreign key (user_id, task_id) references public.todo_tasks (user_id, id)
);
create index if not exists todo_pomodoros_changed on public.todo_pomodoros (user_id, updated_at);

-- The key that lets an iPhone shortcut add to-dos without a sign-in. Only its hash is stored, so nobody can read the key here.
create table if not exists public.todo_keys (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  hash       text not null unique check (hash ~ '^[0-9a-f]{64}$'), -- SHA-256
  time_zone  text not null,           -- where you are, so "today" is your today
  updated_at timestamptz not null default clock_timestamp()
);

-- ---------- the time of the last change ----------

-- The app asks only for what changed since the last time, so the database sets this time itself.
create or replace function public.todo_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;
revoke all on function public.todo_touch() from public, anon, authenticated;

-- ---------- the categories that everybody has ----------

-- Gives a person the categories Birthday and Anniversary, on top of the list. A category that already has the name becomes it.
create or replace function public.todo_defaults(owner uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  one record;
begin
  for one in select * from (values ('birthday', 'Birthday', '#f9b8cf', -2), ('anniversary', 'Anniversary', '#f0a3a0', -1)) v(fixed, name, color, "position") loop
    continue when exists (select from public.todo_categories c where c.user_id = owner and c.fixed = one.fixed);
    update public.todo_categories c set fixed = one.fixed, name = one.name, position = one.position
      where c.id = (select o.id from public.todo_categories o where o.user_id = owner and not o.is_deleted and lower(trim(o.name)) = one.fixed order by o.position limit 1);
    if not found then
      insert into public.todo_categories (id, user_id, name, color, position, fixed) values (gen_random_uuid(), owner, one.name, one.color, one.position, one.fixed);
    end if;
  end loop;
end $$;
revoke all on function public.todo_defaults(uuid) from public, anon, authenticated;

-- A new person gets them when the account is made.
create or replace function public.todo_new_person() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.todo_defaults(new.id);
  return new;
end $$;
revoke all on function public.todo_new_person() from public, anon, authenticated;
drop trigger if exists todo_defaults on auth.users;
create trigger todo_defaults after insert on auth.users for each row execute function public.todo_new_person();

-- The people who are here already get them now.
do $$ begin
  perform public.todo_defaults(id) from auth.users;
end $$;

-- Nobody who is signed in can add, change or delete one of these two categories.
create or replace function public.todo_keep_fixed() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and (new.fixed is not null or (tg_op = 'UPDATE' and old.fixed is not null)) then
    raise sqlstate 'PT400' using message = 'The categories Birthday and Anniversary cannot be changed or deleted.';
  end if;
  return new;
end $$;
revoke all on function public.todo_keep_fixed() from public, anon, authenticated;
drop trigger if exists keep_fixed on public.todo_categories;
create trigger keep_fixed before insert or update on public.todo_categories for each row execute function public.todo_keep_fixed();

-- ---------- security: everyone sees only their own rows ----------

do $$
declare t text;
begin
  foreach t in array array['todo_categories', 'todo_tasks', 'todo_marks', 'todo_pomodoros', 'todo_keys'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.todo_touch()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    -- (select auth.uid()) instead of auth.uid(): Postgres runs it once per query, not once per row
    execute format('create policy "own rows" on public.%I for all to authenticated
                      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
grant delete on public.todo_keys to authenticated;

-- ---------- adding to-dos from an iPhone shortcut ----------

-- Adds one to-do for each line of "text". It can only add: with the key nobody can read, change or delete anything.
--   day:      today, tomorrow, someday, or a date like 2026-12-31
--   time:     like 09:30
--   category: the name of one of your categories
create or replace function public.todo_add(key text, text text, day text default 'today', "time" text default null, category text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare
  max_lines constant int := 100;
  max_letters constant int := 300;
  owner record;
  wanted text := lower(trim(coalesce(todo_add.day, '')));
  at_time text := nullif(trim(todo_add."time"), '');
  in_category text := nullif(trim(todo_add.category), '');
  on_day date;
  its_category uuid;
  lines text[];
  start double precision := extract(epoch from clock_timestamp()) * 1000;
begin
  select k.user_id, k.time_zone into owner from public.todo_keys k
    where k.hash = encode(sha256(convert_to(trim(todo_add.key), 'UTF8')), 'hex');
  if not found then raise sqlstate 'PT401' using message = 'This key does not work. Make a new one in the Settings of the to-do app.'; end if;

  if wanted in ('', 'today') then on_day := (now() at time zone owner.time_zone)::date;
  elsif wanted = 'tomorrow' then on_day := (now() at time zone owner.time_zone)::date + 1;
  elsif wanted <> 'someday' then
    begin
      if wanted !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise invalid_datetime_format; end if;
      on_day := wanted::date;
    exception when data_exception then
      raise sqlstate 'PT400' using message = 'The day has to be today, tomorrow, someday, or a date like 2026-12-31.';
    end;
  end if;
  if at_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise sqlstate 'PT400' using message = 'The time has to look like 09:30.'; end if;
  if in_category is not null then
    select c.id into its_category from public.todo_categories c
      where c.user_id = owner.user_id and not c.is_deleted and lower(c.name) = lower(in_category) order by c.position limit 1;
    if not found then raise sqlstate 'PT400' using message = format('You have no category with the name %s.', in_category); end if;
  end if;

  -- A line can start with the sign of a list, like "- milk". The sign is left out.
  select array_agg(one.words order by one.nr) into lines from (
    select trim(regexp_replace(l.line, '^\s*([-*•◦]\s+)?', '')) as words, l.nr
      from regexp_split_to_table(todo_add.text, '[\r\n]+') with ordinality l(line, nr)) one
    where one.words <> '';
  if lines is null then raise sqlstate 'PT400' using message = 'There is no text to add.'; end if;
  if cardinality(lines) > max_lines then raise sqlstate 'PT400' using message = format('Send at most %s to-dos at once.', max_lines); end if;
  if exists (select 1 from unnest(lines) line where char_length(line) > max_letters) then
    raise sqlstate 'PT400' using message = format('A to-do can have at most %s letters.', max_letters);
  end if;

  insert into public.todo_tasks (id, user_id, text, day, time, category_id, position)
    select gen_random_uuid(), owner.user_id, normalize(l.line, nfc), on_day, at_time, its_category, start + l.nr
      from unnest(lines) with ordinality l(line, nr);
  return json_build_object('added', cardinality(lines), 'day', on_day,
    'message', format('%s added for %s.', case cardinality(lines) when 1 then '1 to-do' else cardinality(lines) || ' to-dos' end, coalesce(nullif(wanted, ''), 'today')));
end $$;
revoke all on function public.todo_add(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.todo_add(text, text, text, text, text) to anon, authenticated;
