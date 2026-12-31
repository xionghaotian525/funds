-- 安卓/Web Push 提醒所需的表、RLS 与每分钟定时任务。
-- 在 Supabase Dashboard → SQL Editor 中执行；脚本可重复执行。
--
-- 首次执行会建好表和权限。若还没配置 Vault 密钥，定时任务会跳过并给出 NOTICE。
-- 部署 send-reminders Edge Function 并配置密钥后，执行下面这条写入定时任务密钥：
--
-- select vault.create_secret('换成 .env.local 里的 CRON_SECRET', 'push_cron_secret');
--
-- 然后再次执行本脚本，即可创建/覆盖每分钟运行的 cron 任务。

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- 每台设备一条推送订阅；endpoint 由浏览器推送服务生成
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on table public.push_subscriptions from anon;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

drop policy if exists "Users can manage own push subscriptions" on public.push_subscriptions;
create policy "Users can manage own push subscriptions"
on public.push_subscriptions for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- 每个用户一条提醒设置；服务器只读取开关、时间和时区，不读取账目
create table if not exists public.reminder_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  at_time text not null default '21:00'
    check (at_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tz text not null default 'Asia/Shanghai'
    check (tz = 'Asia/Shanghai'),
  last_sent_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.reminder_settings enable row level security;

revoke all on table public.reminder_settings from anon;
grant select, insert, update on table public.reminder_settings to authenticated;

drop policy if exists "Users can manage own reminder settings" on public.reminder_settings;
create policy "Users can manage own reminder settings"
on public.reminder_settings for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create or replace function public.touch_reminder_settings_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists reminder_settings_updated_at on public.reminder_settings;
create trigger reminder_settings_updated_at
before update on public.reminder_settings
for each row execute function public.touch_reminder_settings_updated_at();

-- 用 Vault 中的自定义密钥调用 Edge Function，避免把密钥直接写进 cron.job 命令。
-- 同一个任务名再次 schedule 会覆盖旧任务。
do $$
declare
  v_cron_secret text;
  v_cron_sql text;
begin
  select decrypted_secret
    into v_cron_secret
  from vault.decrypted_secrets
  where name = 'push_cron_secret';

  if v_cron_secret is null then
    raise notice '已创建/更新推送表；尚未找到 Vault 密钥 push_cron_secret，因此未创建定时任务。';
    return;
  end if;

  v_cron_sql := format($cron$
    select net.http_post(
      url := 'https://cyrdwkagsafzwwrnubpb.supabase.co/functions/v1/send-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', %L
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    ) as request_id;
  $cron$, v_cron_secret);

  perform cron.schedule(
    'send-ledger-reminders',
    '* * * * *',
    v_cron_sql
  );
end;
$$;
