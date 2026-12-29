-- Classement personnel. À lancer une fois dans Supabase > SQL Editor > Run (sans risque si relancé).
alter table public.members add column if not exists ranking uuid[] not null default '{}'
  check (cardinality(ranking) <= 5000);
grant update (ranking) on public.members to authenticated;
notify pgrst, 'reload schema';
