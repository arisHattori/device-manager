-- ローカル検証用ブートストラップ (Docker が使えない環境で、素のPostgresに
-- Supabase相当の最小要素を再現する)。本番/Supabase CLI環境では不要。
-- 実行順序: このファイル -> gotrue migrate (auth.* テーブル作成) -> 本来のmigrations -> seed.sql

create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

grant anon, authenticated, service_role to app;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Supabase本体が提供する auth.uid() 相当 (request.jwt.claims の sub を読む)
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;

-- public スキーマのテーブル権限 (Supabase本体のpostgresイメージが標準で付与するもの)。
-- 行単位の制御はRLSポリシーが担うため、ここでの権限付与はテーブル/カラム単位の
-- 広い許可でよい。このファイルは「本来のmigrations」より前に一度だけ実行する想定
-- だが、public スキーマ自体は本来のmigrationsが作るため、テーブル権限の付与は
-- migrations適用後にも再実行できるよう別ブロックにしておく。
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;
