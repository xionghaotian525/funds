-- 在 Supabase Dashboard → SQL Editor 中一次性执行。
-- 每个登录用户一行完整账本快照，RLS 保证用户只能访问自己的备份。

create table if not exists public.ledger_backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.ledger_backups enable row level security;

revoke all on table public.ledger_backups from anon;
grant select, insert, update on table public.ledger_backups to authenticated;

drop policy if exists "Users can read own ledger backup" on public.ledger_backups;
create policy "Users can read own ledger backup"
on public.ledger_backups for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own ledger backup" on public.ledger_backups;
create policy "Users can create own ledger backup"
on public.ledger_backups for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own ledger backup" on public.ledger_backups;
create policy "Users can update own ledger backup"
on public.ledger_backups for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create or replace function public.touch_ledger_backup_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ledger_backups_updated_at on public.ledger_backups;
create trigger ledger_backups_updated_at
before update on public.ledger_backups
for each row execute function public.touch_ledger_backup_updated_at();
