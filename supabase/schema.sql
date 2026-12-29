-- À coller une seule fois dans Supabase > SQL Editor > Run.
-- Chaque foyer est limité à 2 personnes et ne voit que ses propres données.

create table public.households (
  id          uuid primary key default gen_random_uuid(),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  tmdb_key    text not null default '' check (length(tmdb_key) <= 400),
  subs        text[] not null default '{}',
  created_at  timestamptz not null default now()
);

create table public.members (
  user_id      uuid primary key references auth.users on delete cascade,
  household_id uuid not null references public.households on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 30),
  joined_at    timestamptz not null default clock_timestamp(),
  ranking      uuid[] not null default '{}' check (cardinality(ranking) <= 5000)
);
create index on public.members (household_id);

create table public.titles (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  tmdb_id      integer not null,
  media_type   text not null check (media_type in ('movie', 'tv')),
  title        text not null,
  year         integer,
  poster_path  text,
  overview     text not null default '',
  runtime      integer,
  seasons      integer,
  genres       text[] not null default '{}',
  providers    jsonb not null default '{}',
  providers_at timestamptz not null default now(),
  status       text not null default 'todo' check (status in ('todo', 'seen')),
  watched_at   timestamptz,
  added_by     uuid references auth.users on delete set null,
  created_at   timestamptz not null default now(),
  unique (household_id, media_type, tmdb_id)
);

create table public.votes (
  title_id uuid not null references public.titles on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  desire   smallint check (desire between 1 and 3),
  rating   smallint check (rating between 1 and 10),
  primary key (title_id, user_id)
);

-- Le foyer de la personne connectée (security definer : évite la récursion des règles).
create function public.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.members where user_id = (select auth.uid())
$$;

create function public.create_household(member_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  insert into public.households default values returning id into h;
  insert into public.members (user_id, household_id, name) values (auth.uid(), h, trim(member_name));
end $$;

create function public.join_household(code text, member_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  -- Le verrou empêche deux arrivées simultanées de dépasser 2 personnes.
  select id into h from public.households
    where invite_code = upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')) for update;
  if h is null then raise exception 'unknown_code'; end if;
  if (select count(*) from public.members where household_id = h) >= 2 then raise exception 'household_full'; end if;
  insert into public.members (user_id, household_id, name) values (auth.uid(), h, trim(member_name));
end $$;

alter table public.households enable row level security;
alter table public.members    enable row level security;
alter table public.titles     enable row level security;
alter table public.votes      enable row level security;

create policy "voir son foyer"      on public.households for select to authenticated using (id = (select public.my_household()));
create policy "régler son foyer"    on public.households for update to authenticated using (id = (select public.my_household()));
create policy "voir les membres"    on public.members for select to authenticated using (household_id = (select public.my_household()));
create policy "changer son prénom"  on public.members for update to authenticated using (user_id = (select auth.uid()));
create policy "voir la liste"       on public.titles for select to authenticated using (household_id = (select public.my_household()));
create policy "ajouter"             on public.titles for insert to authenticated
  with check (household_id = (select public.my_household()) and added_by = (select auth.uid()));
create policy "modifier"            on public.titles for update to authenticated using (household_id = (select public.my_household()));
create policy "retirer"             on public.titles for delete to authenticated using (household_id = (select public.my_household()));
-- La sous-requête passe par les règles de titles : seuls les titres du foyer sont visibles.
create policy "voir les votes"      on public.votes for select to authenticated using (title_id in (select id from public.titles));
create policy "voter pour soi"      on public.votes for insert to authenticated
  with check (user_id = (select auth.uid()) and title_id in (select id from public.titles));
create policy "changer son vote"    on public.votes for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and title_id in (select id from public.titles));

-- Droits explicites : on repart de zéro, puis on n'ouvre que le nécessaire.
revoke all on public.households, public.members, public.titles, public.votes from anon, authenticated;
grant select on public.households, public.members, public.titles, public.votes to authenticated;
grant update (tmdb_key, subs) on public.households to authenticated;
grant update (name, ranking) on public.members to authenticated;
grant insert, delete on public.titles to authenticated;
grant update (status, watched_at, runtime, seasons, poster_path, providers, providers_at) on public.titles to authenticated;
grant insert, update on public.votes to authenticated;

revoke execute on function public.my_household(), public.create_household(text), public.join_household(text, text) from public, anon;
grant execute on function public.my_household(), public.create_household(text), public.join_household(text, text) to authenticated;

-- Synchronisation en direct entre les deux téléphones.
alter publication supabase_realtime add table public.households, public.members, public.titles, public.votes;
