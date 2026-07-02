-- =============================================================
-- デバイス台帳管理システム 初期スキーマ
-- 対象: Supabase (PostgreSQL 15+) / ローカル (supabase start)
-- =============================================================

-- -------------------------------------------------------------
-- 1. ENUM 型
-- -------------------------------------------------------------

create type public.user_role as enum ('admin', 'member', 'external');

create type public.device_category as enum (
  'smartphone',   -- スマートフォン
  'tablet',       -- タブレット
  'laptop',       -- ノートPC
  'desktop',      -- デスクトップPC
  'monitor',      -- モニター
  'printer',      -- プリンター
  'peripheral',   -- 周辺機器
  'other'         -- その他
);

create type public.device_status as enum (
  'available',    -- 利用可能
  'on_loan',      -- 貸出中
  'repair',       -- 修理中
  'retired'       -- 廃棄済み
);

-- -------------------------------------------------------------
-- 2. テーブル定義
-- -------------------------------------------------------------

-- 部署
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ユーザープロフィール (auth.users と 1:1)
create table public.users (
  id            uuid primary key references auth.users (id) on delete cascade,
  name          text not null,
  email         text not null unique,
  role          public.user_role not null default 'external',
  department_id uuid references public.departments (id) on delete set null,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 対応OSマスタ (メーカー/機種名/対応OSバージョン。手動管理)
create table public.os_support (
  id                     uuid primary key default gen_random_uuid(),
  manufacturer           text not null,
  model_name             text not null,
  os_family              text,                          -- iOS / Android / Windows / macOS など
  supported_os_versions  text[] not null default '{}',  -- 例: {"17","18"}
  latest_os_version      text,
  support_end_date       date,
  notes                  text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (manufacturer, model_name)
);

-- 端末
create table public.devices (
  id                 uuid primary key default gen_random_uuid(),
  device_code        text not null unique
                     constraint devices_code_format check (device_code ~ '^[A-Z]{1,5}-[0-9]{3,}$'),
  name               text not null,
  category           public.device_category not null,
  manufacturer       text,
  model_name         text,
  os_support_id      uuid references public.os_support (id) on delete set null,
  current_os_version text,                              -- スマホ/タブレット等のみ使用
  serial_number      text,
  purchase_date      date,
  status             public.device_status not null default 'available',
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index devices_category_idx on public.devices (category);
create index devices_status_idx on public.devices (status);

-- 貸出/返却記録
create table public.loans (
  id               uuid primary key default gen_random_uuid(),
  device_id        uuid not null references public.devices (id),
  user_id          uuid not null references public.users (id),   -- 借りている人
  loaned_at        timestamptz not null default now(),
  due_date         date,
  returned_at      timestamptz,
  due_notified_at  timestamptz,                                   -- Slack期限通知の送信済みフラグ
  created_by       uuid not null references public.users (id) default auth.uid(),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint loans_return_after_loan check (returned_at is null or returned_at >= loaned_at)
);

-- 同一端末の同時貸出を禁止 (未返却レコードは端末ごとに1件まで)
create unique index loans_one_active_per_device on public.loans (device_id) where returned_at is null;
create index loans_user_idx on public.loans (user_id);
create index loans_due_idx on public.loans (due_date) where returned_at is null;

-- システム設定 (key-value)
create table public.settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.users (id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- 監査ログ (読み取り専用。トリガー経由でのみ書き込まれる)
create table public.activity_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.users (id) on delete set null,
  action      text not null,          -- insert / update / delete
  entity_type text not null,          -- テーブル名
  entity_id   text,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index activity_logs_created_idx on public.activity_logs (created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);

-- -------------------------------------------------------------
-- 3. 初期設定値
-- -------------------------------------------------------------

insert into public.settings (key, value, description) values
  ('device_code_prefix', '"AN"',  '端末コードの自動採番プレフィックス'),
  ('due_soon_days',      '3',     '貸出期限の何日前にSlack通知するか'),
  ('slack_webhook_url',  'null',  'Slack Incoming Webhook URL (未設定時は通知しない)');

-- -------------------------------------------------------------
-- 4. ロール判定ヘルパー関数
--    (users テーブル自身の RLS と再帰しないよう security definer)
-- -------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

-- admin または member (社内ユーザー)
create or replace function public.is_internal()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role in ('admin', 'member') and is_active
  );
$$;

grant execute on function public.is_admin(), public.is_internal() to authenticated;

-- -------------------------------------------------------------
-- 5. トリガー: updated_at 自動更新
-- -------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.departments
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.users
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.os_support
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.devices
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.loans
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------
-- 6. トリガー: auth.users 作成時にプロフィールを自動作成
--    (デフォルトは最小権限の external。admin が昇格させる)
-- -------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'external')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -------------------------------------------------------------
-- 7. トリガー: 端末コード自動採番 (AN-001 形式、手動上書き可)
-- -------------------------------------------------------------

create or replace function public.assign_device_code()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  prefix   text;
  next_num integer;
begin
  -- 手動入力があればそのまま使う (unique 制約と形式 check で担保)
  if new.device_code is not null and new.device_code <> '' then
    return new;
  end if;

  -- 同時採番の競合を防ぐ
  perform pg_advisory_xact_lock(hashtext('device_code_seq'));

  select coalesce(value #>> '{}', 'AN') into prefix
  from public.settings where key = 'device_code_prefix';
  prefix := coalesce(prefix, 'AN');

  select coalesce(max((regexp_match(device_code, '^' || prefix || '-([0-9]+)$'))[1]::integer), 0) + 1
  into next_num
  from public.devices
  where device_code ~ ('^' || prefix || '-[0-9]+$');

  new.device_code := prefix || '-' || lpad(next_num::text, 3, '0');
  return new;
end;
$$;

create trigger assign_device_code
  before insert on public.devices
  for each row execute function public.assign_device_code();

-- -------------------------------------------------------------
-- 8. トリガー: 貸出/返却の整合性と端末ステータス同期
-- -------------------------------------------------------------

-- 貸出前チェック: 利用可能な端末のみ貸出可
create or replace function public.check_loan_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  dev_status public.device_status;
begin
  select status into dev_status from public.devices where id = new.device_id for update;
  if dev_status is null then
    raise exception '端末が見つかりません';
  end if;
  if dev_status <> 'available' then
    raise exception 'この端末は現在貸出できません (状態: %)', dev_status;
  end if;
  return new;
end;
$$;

create trigger check_loan_insert
  before insert on public.loans
  for each row execute function public.check_loan_insert();

-- 非 admin による貸出レコード更新は「自分の貸出の返却」のみに制限
create or replace function public.guard_loan_update()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if old.user_id <> auth.uid() then
    raise exception '自分の貸出のみ操作できます';
  end if;

  -- member が変更できるのは returned_at (null→値) と notes のみ
  if new.device_id  is distinct from old.device_id
     or new.user_id   is distinct from old.user_id
     or new.loaned_at is distinct from old.loaned_at
     or new.due_date  is distinct from old.due_date
     or new.created_by is distinct from old.created_by
     or new.due_notified_at is distinct from old.due_notified_at then
    raise exception '返却操作以外の項目は変更できません';
  end if;

  if old.returned_at is not null and new.returned_at is distinct from old.returned_at then
    raise exception '返却済みの記録は変更できません';
  end if;

  return new;
end;
$$;

create trigger guard_loan_update
  before update on public.loans
  for each row execute function public.guard_loan_update();

-- 端末ステータスの同期 (貸出→on_loan / 返却→available)
create or replace function public.sync_device_status()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.devices set status = 'on_loan' where id = new.device_id;
  elsif tg_op = 'UPDATE' and old.returned_at is null and new.returned_at is not null then
    update public.devices set status = 'available' where id = new.device_id;
  elsif tg_op = 'DELETE' and old.returned_at is null then
    update public.devices set status = 'available' where id = old.device_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger sync_device_status
  after insert or update or delete on public.loans
  for each row execute function public.sync_device_status();

-- -------------------------------------------------------------
-- 9. トリガー: 監査ログの自動記録 (security definer で RLS を迂回)
-- -------------------------------------------------------------

create or replace function public.log_activity()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  rec_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  rec_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  eid     text;
begin
  eid := coalesce(
    coalesce(rec_new ->> 'id', rec_old ->> 'id'),
    coalesce(rec_new ->> 'key', rec_old ->> 'key')
  );
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    eid,
    jsonb_strip_nulls(jsonb_build_object('old', rec_old, 'new', rec_new))
  );
  return coalesce(new, old);
end;
$$;

create trigger log_activity after insert or update or delete on public.departments
  for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.users
  for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.os_support
  for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.devices
  for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.loans
  for each row execute function public.log_activity();
create trigger log_activity after insert or update or delete on public.settings
  for each row execute function public.log_activity();

-- -------------------------------------------------------------
-- 10. トリガー: 非 admin による自分のプロフィール更新の制限
--     (role / department / is_active の自己変更を禁止)
-- -------------------------------------------------------------

create or replace function public.guard_user_update()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.department_id is distinct from old.department_id
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email then
    raise exception 'この項目は管理者のみ変更できます';
  end if;
  return new;
end;
$$;

create trigger guard_user_update
  before update on public.users
  for each row execute function public.guard_user_update();

-- -------------------------------------------------------------
-- 11. RLS ポリシー
-- -------------------------------------------------------------

alter table public.departments   enable row level security;
alter table public.users         enable row level security;
alter table public.os_support    enable row level security;
alter table public.devices       enable row level security;
alter table public.loans         enable row level security;
alter table public.settings      enable row level security;
alter table public.activity_logs enable row level security;

-- departments: 社内ユーザーは閲覧可、変更は admin のみ
create policy departments_select on public.departments
  for select to authenticated using (public.is_internal());
create policy departments_admin_all on public.departments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- users: 社内ユーザーは全員閲覧可、external は自分のみ。
--        更新は admin または本人 (項目制限は guard_user_update トリガー)
create policy users_select on public.users
  for select to authenticated using (public.is_internal() or id = auth.uid());
create policy users_update on public.users
  for update to authenticated
  using (public.is_admin() or id = auth.uid())
  with check (public.is_admin() or id = auth.uid());
create policy users_admin_insert on public.users
  for insert to authenticated with check (public.is_admin());
create policy users_admin_delete on public.users
  for delete to authenticated using (public.is_admin());

-- os_support: 社内ユーザーは閲覧可、CRUD は admin のみ
create policy os_support_select on public.os_support
  for select to authenticated using (public.is_internal());
create policy os_support_admin_all on public.os_support
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- devices: 社内ユーザーは全端末閲覧可、
--          external は自分が現在借りている端末のみ閲覧可。変更は admin のみ
create policy devices_select on public.devices
  for select to authenticated
  using (
    public.is_internal()
    or exists (
      select 1 from public.loans l
      where l.device_id = devices.id
        and l.user_id = auth.uid()
        and l.returned_at is null
    )
  );
create policy devices_admin_all on public.devices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- loans: 社内ユーザーは全記録閲覧可、external は自分の記録のみ。
--        貸出登録は admin (誰でも指定可) / member (自分のみ)。
--        更新は admin または本人 (項目制限は guard_loan_update トリガー)。
create policy loans_select on public.loans
  for select to authenticated
  using (public.is_internal() or user_id = auth.uid());
create policy loans_insert on public.loans
  for insert to authenticated
  with check (
    public.is_admin()
    or (public.is_internal() and user_id = auth.uid() and created_by = auth.uid())
  );
create policy loans_update on public.loans
  for update to authenticated
  using (public.is_admin() or (public.is_internal() and user_id = auth.uid()))
  with check (public.is_admin() or (public.is_internal() and user_id = auth.uid()));
create policy loans_admin_delete on public.loans
  for delete to authenticated using (public.is_admin());

-- settings: admin のみ (閲覧含む。Webhook URL 等の秘匿情報を含むため)
create policy settings_admin_all on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- activity_logs: admin のみ閲覧可。書き込みポリシーは定義しない
-- (= どのロールも直接書き込み不可。log_activity トリガー経由でのみ記録される)
create policy activity_logs_admin_select on public.activity_logs
  for select to authenticated using (public.is_admin());

-- 権限レベルでも直接書き込みを遮断 (RLS との二重防御)
revoke insert, update, delete on public.activity_logs from authenticated, anon;
