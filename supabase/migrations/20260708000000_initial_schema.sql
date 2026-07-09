-- =============================================================
-- Device Ledger 初期スキーマ
-- 対象: Supabase (PostgreSQL) / ローカル (supabase start, Docker)
-- 参照: device-ledger-spec.md セクション4, CLAUDE.md ロール区分の運用
-- =============================================================

-- -------------------------------------------------------------
-- 1. ENUM 型
-- -------------------------------------------------------------

create type public.user_role as enum ('admin', 'member', 'external');

create type public.device_category as enum (
  'smartphone',  -- スマホ
  'tablet',      -- タブレット
  'pc',          -- PC
  'printer',     -- プリンター
  'peripheral'   -- 周辺機器
);

create type public.device_status as enum (
  'available',  -- 貸出可能 (緑バッジ)
  'lending',    -- 貸出中 (青バッジ)
  'retired'     -- 廃止 (グレーバッジ)
);

-- -------------------------------------------------------------
-- 2. テーブル定義
-- -------------------------------------------------------------

-- 4-1. グループマスタ (旧 departments)
create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        varchar(100) not null,
  description text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- 4-2. ユーザープロフィール (auth.users と 1:1)
-- role='member' は「運用担当者」として扱う (内部メンバーは全員 operator 権限を持つ)
-- role='external' は「利用者」専用 (QR貸出・返却・自分の貸出端末閲覧のみ)
create table public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null unique,
  name        text not null,
  role        public.user_role not null default 'external',
  group_id    uuid references public.groups (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- 4-5. 対応OSマスタ (メーカー・機種名・対応OSバージョン。手動管理、自動収集はしない)
create table public.os_support (
  id                    uuid primary key default gen_random_uuid(),
  manufacturer          text not null,
  model_name            text not null,
  os_type               text,                          -- iOS / Android / Windows / macOS など
  supported_os_versions text[] not null default '{}',
  latest_os_version     text,
  support_end_date      date,
  notes                 text,
  created_at            timestamptz not null default now(),
  unique (manufacturer, model_name)
);

-- 4-3. 端末
-- 注記(2026-07-09): 4-3のカラム一覧には無いが、7-3の検索仕様
-- (「端末名・管理コード・機種名・メーカーで横断検索」)が model とは別に
-- 「端末名」を検索対象として要求しているため name を追加する。任意入力。
create table public.devices (
  id           uuid primary key default gen_random_uuid(),
  device_code  text not null unique
               constraint devices_code_format check (device_code ~ '^[A-Z]{1,5}-[0-9]{3,}$'),
  name         text,       -- 端末名 (任意入力の表示名。7-3の検索対象)
  category     public.device_category not null,
  manufacturer text,
  model        text,       -- スマホ/タブレット/PCのみ入力 (プリンター/周辺機器では非表示)
  os_type      text,       -- 同上
  os_version   text,       -- 同上
  status       public.device_status not null default 'available',
  created_at   timestamptz not null default now()
);

create index devices_category_idx on public.devices (category);
create index devices_status_idx on public.devices (status);

-- 4-4. 貸出/返却記録
create table public.loans (
  id           uuid primary key default gen_random_uuid(),
  device_id    uuid not null references public.devices (id),
  user_id      uuid not null references public.users (id),
  borrowed_at  timestamptz not null default now(),
  due_date     date,
  returned_at  timestamptz,
  notified_at  timestamptz,  -- 返却リマインドSlack通知の送信済みフラグ (7-4)
  constraint loans_return_after_borrow check (returned_at is null or returned_at >= borrowed_at)
);

-- 同一端末の同時貸出を禁止 (未返却レコードは端末ごとに1件まで)
create unique index loans_one_active_per_device on public.loans (device_id) where returned_at is null;
create index loans_user_idx on public.loans (user_id);
create index loans_due_idx on public.loans (due_date) where returned_at is null;

-- 4-6. システム設定 (adminのみアクセス可)
create table public.settings (
  key         text primary key,
  value       jsonb not null,
  description text
);

-- 4-7. 変更履歴 (読み取り専用の監査ログ、サービスロール経由のみ書き込み)
create table public.activity_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.users (id) on delete set null,
  action      text not null,   -- insert / update / delete
  entity_type text not null,   -- テーブル名
  entity_id   text,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index activity_logs_created_idx on public.activity_logs (created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);

-- -------------------------------------------------------------
-- 3. 初期設定値 (4-6 の4項目のみ。日本語ラベルは設定画面側で付与)
-- -------------------------------------------------------------

insert into public.settings (key, value, description) values
  ('max_loan_days',         '30',    '貸出上限日数'),
  ('return_reminder_days',  '3',     '返却リマインド日数 (Slack通知のトリガー)'),
  ('allow_external_borrow', 'true',  '社外利用者への貸出可否'),
  ('auto_refresh_interval', '60',    'ダッシュボード自動更新間隔 (秒)');

-- -------------------------------------------------------------
-- 4. ロール判定ヘルパー関数
--    (users テーブル自身の RLS と再帰しないよう security definer)
-- -------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin');
$$;

-- role='member' は運用担当者として扱う (CLAUDE.md ロール区分の運用を参照)
create or replace function public.is_operator()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.users where id = auth.uid() and role in ('admin', 'member'));
$$;

create or replace function public.current_role_value()
returns public.user_role
language sql stable security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

grant execute on function public.is_admin(), public.is_operator(), public.current_role_value() to authenticated;

-- -------------------------------------------------------------
-- 5. トリガー: auth.users 作成時にプロフィールを自動作成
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
-- 6. トリガー: 端末コード自動採番 (AN-001 形式、手動上書き可、重複はUNIQUE制約で検知)
-- -------------------------------------------------------------

create or replace function public.assign_device_code()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  prefix   constant text := 'AN';
  next_num integer;
begin
  if new.device_code is not null and new.device_code <> '' then
    return new;  -- 手動上書き。UNIQUE制約 + CHECK制約で整合性を担保
  end if;

  perform pg_advisory_xact_lock(hashtext('device_code_seq'));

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
-- 7. トリガー: 貸出/返却の整合性・社外貸出許可設定・端末ステータス同期
-- -------------------------------------------------------------

-- 貸出登録前チェック: 利用可能な端末のみ・allow_external_borrow設定を強制
create or replace function public.check_loan_insert()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  dev_status    public.device_status;
  borrower_role public.user_role;
  allow_external boolean;
begin
  select status into dev_status from public.devices where id = new.device_id for update;
  if dev_status is null then
    raise exception '端末が見つかりません';
  end if;
  if dev_status <> 'available' then
    raise exception 'この端末は現在貸出できません (状態: %)', dev_status;
  end if;

  select role into borrower_role from public.users where id = new.user_id;
  if borrower_role = 'external' then
    select (value #>> '{}')::boolean into allow_external
    from public.settings where key = 'allow_external_borrow';
    if coalesce(allow_external, false) is false then
      raise exception '社外利用者への貸出は現在許可されていません';
    end if;
  end if;

  return new;
end;
$$;

create trigger check_loan_insert
  before insert on public.loans
  for each row execute function public.check_loan_insert();

-- 非 admin/operator (= external) による貸出更新は「自分の貸出の返却」のみに制限
create or replace function public.guard_loan_update()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  -- auth.uid() が null = JWTクレームの無いサービスコンテキスト
  -- (superuserによる直接操作・バッチ処理等)。RLSではなくトリガー内の
  -- 判定なので、service_role相当として信頼して素通りさせる。
  if auth.uid() is null or public.is_operator() then
    return new;  -- admin / member(運用担当者) は誰の貸出でも返却操作可能
  end if;

  if old.user_id <> auth.uid() then
    raise exception '自分の貸出のみ操作できます';
  end if;
  if old.returned_at is not null then
    raise exception '返却済みの記録は変更できません';
  end if;
  if new.device_id is distinct from old.device_id
     or new.user_id is distinct from old.user_id
     or new.borrowed_at is distinct from old.borrowed_at
     or new.due_date is distinct from old.due_date then
    raise exception '返却操作以外の項目は変更できません';
  end if;

  return new;
end;
$$;

create trigger guard_loan_update
  before update on public.loans
  for each row execute function public.guard_loan_update();

-- 端末ステータスの同期 (貸出→lending / 返却→available)
create or replace function public.sync_device_status()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.devices set status = 'lending' where id = new.device_id;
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

-- 貸出中の端末は削除不可 (7-5 エラーハンドリング方針)
create or replace function public.guard_device_delete()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'lending' then
    raise exception '貸出中の端末は削除できません';
  end if;
  return old;
end;
$$;

create trigger guard_device_delete
  before delete on public.devices
  for each row execute function public.guard_device_delete();

-- -------------------------------------------------------------
-- 8. トリガー: 監査ログの自動記録 (security definer で RLS を迂回)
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

create trigger log_activity after insert or update or delete on public.groups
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
-- 9. トリガー: 非 admin によるユーザーの role / group 自己変更を禁止
--    (利用者管理画面での変更は admin のみ許可)
-- -------------------------------------------------------------

create or replace function public.guard_user_update()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  -- auth.uid() が null = JWTクレームの無いサービスコンテキスト
  -- (superuserによる直接操作・バッチ処理等)。信頼して素通りさせる。
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.group_id is distinct from old.group_id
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
-- 10. RLS ポリシー
-- -------------------------------------------------------------

alter table public.groups        enable row level security;
alter table public.users         enable row level security;
alter table public.os_support     enable row level security;
alter table public.devices       enable row level security;
alter table public.loans         enable row level security;
alter table public.settings      enable row level security;
alter table public.activity_logs enable row level security;

-- groups: 社内(admin+operator)は閲覧可、変更は admin のみ
create policy groups_select on public.groups
  for select to authenticated using (public.is_operator());
create policy groups_admin_all on public.groups
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- users: 社内は全員閲覧可 (貸出先選択・利用者管理のため)、external は自分のみ。
--        更新は admin のみ (role/group変更を含むため)。本人による自己更新は不可。
create policy users_select on public.users
  for select to authenticated using (public.is_operator() or id = auth.uid());
create policy users_update on public.users
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy users_admin_delete on public.users
  for delete to authenticated using (public.is_admin());
-- INSERT は handle_new_user トリガー (security definer) 経由のみ。アプリからの直接INSERTポリシーは設けない。

-- os_support: 社内(admin+operator)は閲覧可、CRUD は admin のみ
create policy os_support_select on public.os_support
  for select to authenticated using (public.is_operator());
create policy os_support_admin_all on public.os_support
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- devices: 社内(admin+operator)は全端末閲覧可、
--          external は自分が現在借りている端末のみ閲覧可。
--          登録(自己登録含む)は admin/operator。編集・廃止・削除は admin のみ
create policy devices_select on public.devices
  for select to authenticated
  using (
    public.is_operator()
    or exists (
      select 1 from public.loans l
      where l.device_id = devices.id and l.user_id = auth.uid() and l.returned_at is null
    )
  );
create policy devices_insert on public.devices
  for insert to authenticated with check (public.is_operator());
create policy devices_admin_update on public.devices
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy devices_admin_delete on public.devices
  for delete to authenticated using (public.is_admin());

-- loans: 社内(admin+operator)は全記録閲覧可・貸出/返却とも誰の分でも操作可。
--        external は自分の記録のみ閲覧・自分宛の貸出登録・自分の返却のみ可
--        (社外貸出可否は check_loan_insert トリガーで強制)
create policy loans_select on public.loans
  for select to authenticated using (public.is_operator() or user_id = auth.uid());
create policy loans_insert on public.loans
  for insert to authenticated
  with check (public.is_operator() or user_id = auth.uid());
create policy loans_update on public.loans
  for update to authenticated
  using (public.is_operator() or user_id = auth.uid())
  with check (public.is_operator() or user_id = auth.uid());
create policy loans_admin_delete on public.loans
  for delete to authenticated using (public.is_admin());

-- settings: admin のみ (閲覧含む)
create policy settings_admin_all on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- activity_logs: admin のみ閲覧可。書き込みポリシーは定義しない
-- (= どのロールも直接書き込み不可。log_activity トリガー経由でのみ記録される)
create policy activity_logs_admin_select on public.activity_logs
  for select to authenticated using (public.is_admin());

-- 権限レベルでも直接書き込みを遮断 (RLS との二重防御)
revoke insert, update, delete on public.activity_logs from authenticated, anon;
