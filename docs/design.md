# デバイス台帳管理システム 設計書

社内開発チーム向けに「誰がどの端末を持っているか」を可視化するデバイス台帳管理システム。
MDM 的なリモート制御は行わない。単一チーム向けの社内ツールであり、マルチテナント SaaS ではない。

## 1. 役割と権限マトリクス

| 操作 | admin | internal member | external client |
|---|---|---|---|
| 端末一覧の閲覧 | ✅ 全件 | ✅ 全件 | ✅ 自分が借用中の端末のみ |
| 端末の登録・編集・削除 | ✅ | ❌ | ❌ |
| 貸出の登録 | ✅ 任意のユーザー宛 | ✅ 自分宛のみ | ❌ |
| 返却の登録 | ✅ 任意の貸出 | ✅ 自分の貸出のみ | ❌ |
| 貸出記録の閲覧 | ✅ 全件 | ✅ 全件 | ✅ 自分の記録のみ |
| マスタデータ（os_support）のCRUD | ✅ | 閲覧のみ | ❌ |
| 部署・ユーザー管理 | ✅ | 閲覧のみ | 自分のプロフィールのみ |
| システム設定（settings） | ✅ | ❌ | ❌ |
| 監査ログ（activity_logs）の閲覧 | ✅ | ❌ | ❌ |
| 監査ログへの直接書き込み | ❌（全ロール不可。トリガー経由のみ） | ❌ | ❌ |

ロールは `public.users.role`（enum: `admin` / `member` / `external`）で管理する。
新規サインアップ時は最小権限の `external` で自動作成し、admin が昇格させる運用とする。

## 2. データモデル

### 2.1 ER 図

```mermaid
erDiagram
    departments ||--o{ users : "所属"
    users ||--o{ loans : "借用者"
    devices ||--o{ loans : "貸出対象"
    os_support ||--o{ devices : "機種マスタ参照"
    users ||--o{ activity_logs : "操作者"

    departments {
        uuid id PK
        text name UK
    }
    users {
        uuid id PK "auth.users と 1:1"
        text name
        text email UK
        user_role role "admin/member/external"
        uuid department_id FK
        boolean is_active
    }
    os_support {
        uuid id PK
        text manufacturer
        text model_name
        text os_family
        text_arr supported_os_versions
        text latest_os_version
        date support_end_date
    }
    devices {
        uuid id PK
        text device_code UK "AN-001形式・自動採番/手動上書き可"
        text name
        device_category category
        text manufacturer
        text model_name
        uuid os_support_id FK
        text current_os_version
        text serial_number
        date purchase_date
        device_status status
    }
    loans {
        uuid id PK
        uuid device_id FK
        uuid user_id FK "借用者"
        timestamptz loaned_at
        date due_date
        timestamptz returned_at "null=貸出中"
        timestamptz due_notified_at "Slack通知済みフラグ"
        uuid created_by FK
    }
    settings {
        text key PK
        jsonb value
    }
    activity_logs {
        bigint id PK
        uuid actor_id FK
        text action "insert/update/delete"
        text entity_type
        text entity_id
        jsonb details
    }
```

### 2.2 設計上のポイント

- **貸出状態の表現**: `loans.returned_at IS NULL` が「貸出中」。部分ユニークインデックス
  `loans_one_active_per_device` により同一端末の二重貸出を DB レベルで禁止する。
  `devices.status` はトリガー（`sync_device_status`）で自動同期し、一覧表示を高速にする。
- **端末コード自動採番**: `BEFORE INSERT` トリガーで `device_code` が空なら
  `settings.device_code_prefix`（既定 `AN`）+ 既存最大番号 + 1 を `AN-001` 形式で採番。
  値が入っていればそのまま使う（手動上書き）。advisory lock で同時採番の競合を防止。
  形式は CHECK 制約 `^[A-Z]{1,5}-[0-9]{3,}$` で担保。
- **os_support は手動管理のマスタ**: 自動収集はしない。`(manufacturer, model_name)` でユニーク。
  devices からは FK 参照（任意）し、フォームで機種を選ぶと対応 OS 情報を表示できる。
- **activity_logs は読み取り専用**: INSERT/UPDATE/DELETE の RLS ポリシーを一切定義せず、
  さらに `REVOKE INSERT, UPDATE, DELETE ... FROM authenticated` で二重に遮断。
  書き込みは各テーブルに付けた `log_activity` トリガー（SECURITY DEFINER）経由のみ。
- **settings**: key-value（jsonb）。Slack Webhook URL などの秘匿値を含むため閲覧も admin のみ。

### 2.3 カラム制限を RLS だけで表現できない箇所

RLS は行単位の制御しかできないため、以下はトリガーで補完する（DB 内で完結し、API を
バイパスしても破れない）:

- `guard_loan_update`: 非 admin は「自分の貸出の `returned_at`（null→値）と `notes`」しか
  変更できない。返却済みレコードの改変も禁止。
- `guard_user_update`: 非 admin は自分の `role` / `department_id` / `is_active` / `email` を
  変更できない（権限昇格の防止）。

## 3. RLS ポリシー一覧

すべてのテーブルで RLS を有効化。`authenticated` ロールのみ許可（anon はアクセス不可）。
ロール判定は SECURITY DEFINER のヘルパー関数 `is_admin()` / `is_internal()`（admin+member）
で行い、users テーブル自身の RLS との再帰を回避する。

| テーブル | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| departments | internal | admin | admin | admin |
| users | internal / 本人 | admin | admin / 本人（項目制限あり） | admin |
| os_support | internal | admin | admin | admin |
| devices | internal / external は借用中の端末のみ | admin | admin | admin |
| loans | internal / 本人 | admin（任意宛）/ member（自分宛のみ） | admin / 本人（返却のみ） | admin |
| settings | admin | admin | admin | admin |
| activity_logs | admin | ―（ポリシーなし=拒否） | ― | ― |

実体は `supabase/migrations/20260702000000_initial_schema.sql` を参照。

## 4. 画面設計

### 4.1 共通レイアウト（管理画面 / React + Vite）

全画面共通のサイドバーナビゲーション（日本語ラベル）。ロールに応じて項目を出し分ける。

```
┌────────────┬──────────────────────────────┐
│ 📦 デバイス台帳 │  ヘッダー（ユーザー名 / ログアウト）    │
│            ├──────────────────────────────┤
│ ダッシュボード │                              │
│ 端末一覧     │         コンテンツ領域          │
│ 貸出・返却   │                              │
│ マスタ管理   │                              │
│ 部署管理 †   │                              │
│ ユーザー管理 † │                             │
│ 監査ログ †   │                              │
│ 設定 †      │                              │
└────────────┴──────────────────────────────┘
† = admin のみ表示。member は「ダッシュボード / 端末一覧 / 貸出・返却 / マスタ管理(閲覧)」。
```

### 4.2 管理者ダッシュボード（`/`）

- KPI タイル: 総端末数 / 貸出中 / 利用可能 / 期限超過
- **ドーナツグラフ**: カテゴリ別端末内訳（スマートフォン・タブレット・ノートPC…）
- **折れ線グラフ**: 月別貸出件数の推移（直近12ヶ月）
- **棒グラフ**: 部署別の貸出中端末数
- 直近のアクティビティ（activity_logs の要約、admin のみ）
- チャートは Recharts を使用。集計はバックエンドの `/dashboard/summary` が返す。

### 4.3 端末一覧・登録フォーム（`/devices`, `/devices/new`, `/devices/:id`）

一覧: カテゴリ / ステータス / キーワードでフィルタできるテーブル。
列: 端末コード、名称、カテゴリ、メーカー/機種、状態、現在の借用者、貸出期限。

登録・編集フォーム — **カテゴリで表示項目が変化する**:

| 項目 | smartphone / tablet | laptop / desktop | printer / peripheral / monitor / other |
|---|---|---|---|
| 端末コード（自動採番・手動上書き可） | ✅ | ✅ | ✅ |
| 名称・シリアル番号・購入日・備考 | ✅ | ✅ | ✅ |
| 機種マスタ選択（os_support から） | ✅ | ✅ | ❌ 非表示 |
| 対応OSバージョン（マスタから自動表示） | ✅ | ✅ | ❌ 非表示 |
| 現在のOSバージョン | ✅ | ✅ | ❌ 非表示 |
| メーカー / 機種名（自由入力） | マスタ選択と連動 | マスタ選択と連動 | ✅ 自由入力 |

端末コード欄は既定で「自動採番（AN-XXX）」のプレースホルダー表示。
「手動で指定する」トグルを ON にすると入力可能になる。

### 4.4 マスタデータ管理（`/masters/os-support`）

os_support の手動 CRUD テーブル。メーカー / 機種名 / OSファミリー / 対応OSバージョン
（タグ入力）/ 最新OS / サポート終了日。admin のみ編集可、member は閲覧のみ。

### 4.5 貸出・返却フロー（`/loans`）

- **admin**: 端末一覧 or 貸出画面から「貸出登録」→ モーダルで端末・ユーザー・期限を選択。
  返却は貸出中一覧の「返却」ボタン。
- **member**: 端末一覧の「利用可能」端末に「借りる」ボタン → 期限を入れて自分宛に貸出登録。
  「マイ端末」タブに自分の借用中端末が並び、「返却する」ボタンで返却。
- 貸出中一覧には期限超過（赤）/ 期限間近（黄）のバッジを表示。

### 4.6 設定（`/settings`、admin のみ）

- 端末コードプレフィックス、期限通知の日数、Slack Webhook URL（テスト送信ボタン付き）
- **外部連携タブ（プレースホルダー）**: Jamf / Intune のカードを「準備中」表示で置く。
  接続フォームは disabled。今回は UI のみで実装しない。

### 4.7 モバイル（React Native + Expo）

member / external client 向け。ログイン → 「マイ端末」:

- 自分が借用中の端末カード一覧（端末コード・名称・写真プレースホルダー・期限）
- 期限が近い端末は警告表示
- member のみ「返却する」ボタンを表示（external は閲覧のみ）
- 貸出履歴タブ

## 5. 実装方針

### 5.1 リポジトリ構成（モノレポ）

```
device-manager/
├── supabase/          # Supabase CLI プロジェクト（config.toml, migrations/, seed.sql）
├── backend/           # FastAPI
│   ├── app/
│   │   ├── main.py
│   │   ├── core/      # 設定・JWT検証・DB接続
│   │   ├── api/       # ルーター（devices, loans, dashboard, masters, settings...）
│   │   └── jobs/      # 期限通知バッチ（APScheduler）
│   └── pyproject.toml
├── frontend/          # React + TypeScript + Vite（管理画面）
└── mobile/            # React Native + Expo
```

### 5.2 認証・認可の流れ

1. フロント/モバイルは **supabase-js の Auth のみ**を使い、メール+パスワードでログインして
   JWT を取得する（ローカルは Supabase CLI の GoTrue）。
2. データアクセスはすべて FastAPI 経由。クライアントは `Authorization: Bearer <JWT>` を付与。
3. FastAPI は `SUPABASE_JWT_SECRET`（ローカルは HS256）で JWT を検証し、リクエストごとに
   DB セッションで以下を実行してから SQL を発行する:
   ```sql
   set local role authenticated;
   select set_config('request.jwt.claims', '<claims JSON>', true);
   ```
   これにより `auth.uid()` が機能し、**RLS が実際の認可レイヤー**になる。
   FastAPI 側の権限チェックは「早期に 403 を返すための補助」であり、抜けても RLS が守る
   （多層防御）。
4. service_role キーはバッチジョブ（Slack 通知の due_notified_at 更新）だけが使用し、
   フロントには一切渡さない。

### 5.3 API 設計（FastAPI, `/api/v1`）

| エンドポイント | メソッド | 用途 | 主な利用ロール |
|---|---|---|---|
| `/dashboard/summary` | GET | KPI + グラフ用集計 | admin, member |
| `/devices` | GET/POST | 一覧（フィルタ・ページング）/ 登録 | 閲覧: 全ロール(RLSで絞込) / 登録: admin |
| `/devices/{id}` | GET/PATCH/DELETE | 詳細 / 編集 / 削除 | admin |
| `/devices/{id}/checkout` | POST | 貸出登録（user_id, due_date） | admin, member(自分) |
| `/devices/{id}/return` | POST | 返却 | admin, member(自分) |
| `/loans` | GET | 貸出記録一覧（`?active=true` 等） | admin, member |
| `/loans/me` | GET | 自分の貸出（モバイル用） | 全ロール |
| `/os-support` | GET/POST, `/{id}` PATCH/DELETE | マスタCRUD | admin（GETはmember可） |
| `/departments`, `/users` | CRUD | 部署・ユーザー管理 | admin |
| `/settings` | GET/PUT | 設定 | admin |
| `/settings/slack/test` | POST | Webhook テスト送信 | admin |
| `/activity-logs` | GET | 監査ログ閲覧 | admin |
| `/integrations/status` | GET | Jamf/Intune プレースホルダー（常に `not_configured`） | admin |

### 5.4 Slack 期限通知

- FastAPI プロセス内で APScheduler の cron ジョブ（毎朝 9:00 JST）を実行。
- 対象: `returned_at IS NULL AND due_date <= today + due_soon_days AND due_notified_at IS NULL`
- `settings.slack_webhook_url` が設定されていれば Incoming Webhook に
  「⏰ AN-012「iPhone 15」の返却期限は 7/5 です（借用者: 山田）」形式で投稿。
- 送信後に `due_notified_at` を記録して重複通知を防ぐ（期限変更時は null に戻して再通知）。
- 通知結果は activity_logs に記録する。

### 5.5 ローカル開発（クラウドアカウント不要）

```bash
supabase start                 # Docker で Postgres + Auth + Studio が起動
supabase db reset              # migrations + seed.sql を適用
cd backend && uvicorn app.main:app --reload
cd frontend && npm run dev
cd mobile && npx expo start
```

seed.sql でデモ用の admin / member / external ユーザー、部署、os_support、端末を投入する。

### 5.6 フロントエンド技術選定

- ルーティング: React Router、サーバ状態: TanStack Query、フォーム: react-hook-form + zod
- UI: Tailwind CSS、グラフ: Recharts
- モバイル: Expo Router + supabase-js（Auth のみ）+ 同じ FastAPI を利用

### 5.7 実装フェーズ

1. **フェーズ1（基盤）**: Supabase ローカル環境 + マイグレーション（本設計で完了）→ FastAPI の認証・RLS 連携 + devices/loans API
2. **フェーズ2（管理画面）**: サイドバー + 端末一覧/フォーム + 貸出返却フロー + マスタ管理
3. **フェーズ3（ダッシュボード・通知）**: 集計 API + グラフ、Slack 通知バッチ、設定画面
4. **フェーズ4（モバイル）**: Expo アプリ（マイ端末・返却）
5. **将来**: Jamf / Intune API 連携（現状はプレースホルダー UI のみ）
