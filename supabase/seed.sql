-- ローカル開発用シードデータ
-- 実行: supabase db reset (migrations 適用後に自動実行される)

-- -------------------------------------------------------------
-- デモ用ログインユーザー (auth.users + auth.identities)
-- パスワードはすべて "password123" (ローカル開発専用。本番では絶対に使わない)
-- auth.users への直接 INSERT は GoTrue のスキーマに合わせた最小構成
-- -------------------------------------------------------------

-- confirmation_token等のトークン系カラムはGoTrueのGo構造体側がNULL非許容の
-- string型でスキャンするため、NULLのままにするとログイン時に
-- "converting NULL to string is unsupported" で失敗する。空文字を明示する。
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  reauthentication_token, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'admin@example.com', crypt('password123', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"],"role":"admin"}', '{"name":"管理者 太郎"}',
   '', '', '', '', '', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'operator@example.com', crypt('password123', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"],"role":"member"}', '{"name":"運用 花子"}',
   '', '', '', '', '', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'external@example.com', crypt('password123', gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"],"role":"external"}', '{"name":"社外 次郎"}',
   '', '', '', '', '', now(), now());

insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
   '{"sub":"11111111-1111-1111-1111-111111111111","email":"admin@example.com"}', 'email', now(), now(), now()),
  (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222',
   '{"sub":"22222222-2222-2222-2222-222222222222","email":"operator@example.com"}', 'email', now(), now(), now()),
  (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333',
   '{"sub":"33333333-3333-3333-3333-333333333333","email":"external@example.com"}', 'email', now(), now(), now());

-- 上記 INSERT により on_auth_user_created トリガーが発火し、public.users にも
-- 対応する行が role 付きで自動作成される。

-- -------------------------------------------------------------
-- グループ
-- -------------------------------------------------------------

insert into public.groups (id, name, description, sort_order) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '開発部', '社内開発チーム', 1),
  ('aaaaaaaa-0000-0000-0000-000000000002', '外部パートナー', '社外協力会社', 2);

update public.users set group_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  where email in ('admin@example.com', 'operator@example.com');
update public.users set group_id = 'aaaaaaaa-0000-0000-0000-000000000002'
  where email = 'external@example.com';

-- -------------------------------------------------------------
-- 対応OSマスタ
-- -------------------------------------------------------------

insert into public.os_support (manufacturer, model_name, os_type, supported_os_versions, latest_os_version) values
  ('Apple', 'iPhone 15', 'iOS', array['17', '18'], '18'),
  ('Apple', 'iPad 10th Gen', 'iPadOS', array['16', '17', '18'], '18'),
  ('Google', 'Pixel 8', 'Android', array['14', '15'], '15'),
  ('Dell', 'Latitude 5440', 'Windows', array['11'], '11');

-- -------------------------------------------------------------
-- 端末 (device_code は自動採番)
-- -------------------------------------------------------------

insert into public.devices (name, category, manufacturer, model, os_type, os_version, status) values
  ('貸出用 iPhone 15 (1号機)', 'smartphone', 'Apple', 'iPhone 15', 'iOS', '18', 'available'),
  ('貸出用 iPad (1号機)',      'tablet',     'Apple', 'iPad 10th Gen', 'iPadOS', '17', 'available'),
  ('開発用ノートPC (1号機)',   'pc',         'Dell', 'Latitude 5440', 'Windows', '11', 'available'),
  ('3階複合機',               'printer',    'Canon', 'imageRUNNER', null, null, 'available'),
  ('会議室キーボード',         'peripheral', 'Logicool', 'MXKeys', null, null, 'available');

-- 1台を社外利用者へ貸出中の状態にしておく (ダッシュボード確認用)
insert into public.loans (device_id, user_id, due_date)
select d.id, u.id, current_date + interval '7 days'
from public.devices d, public.users u
where d.category = 'smartphone' and u.email = 'external@example.com';
