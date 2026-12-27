-- Einmalig im Supabase-Projekt ausführen (SQL Editor → New query → einfügen → Run).
-- Legt eine Tabelle an, in der jeder angemeldete Nutzer nur seine eigenen Zeilen sieht und ändert.
create table if not exists public.kochbuch_sync (
  nutzer     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  schluessel text        not null check (length(schluessel) <= 80),
  wert       jsonb,      -- leer = auf einem Gerät gelöscht
  stand      timestamptz not null default clock_timestamp(),
  primary key (nutzer, schluessel)
);
create index if not exists kochbuch_sync_stand on public.kochbuch_sync (nutzer, stand);

create or replace function public.kochbuch_sync_stand() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.stand := clock_timestamp();
  return new;
end $$;
drop trigger if exists kochbuch_sync_stand on public.kochbuch_sync;
create trigger kochbuch_sync_stand before insert or update on public.kochbuch_sync
  for each row execute function public.kochbuch_sync_stand();

alter table public.kochbuch_sync enable row level security;
drop policy if exists "nur eigene Daten" on public.kochbuch_sync;
create policy "nur eigene Daten" on public.kochbuch_sync for all to authenticated
  using ((select auth.uid()) = nutzer) with check ((select auth.uid()) = nutzer);
revoke all on public.kochbuch_sync from anon;
grant select, insert, update, delete on public.kochbuch_sync to authenticated;
