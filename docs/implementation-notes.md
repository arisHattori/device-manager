# 実装メモ (device-ledger-spec.md を補足する決定事項)

正式仕様は `device-ledger-spec.md`、作業ルールは `CLAUDE.md` を参照。ここには
仕様書に明記されていないが実装上必要だった決定事項のみを記録する。

## ローカル実機検証で見つかった修正 (2026-07-09)

Docker が使えない実行環境で、素の Postgres + ソースビルドした GoTrue (Supabase
Auth本体) を使って実際にログイン〜ダッシュボード表示〜RLSまで通しで検証した。
その過程で以下のバグを発見し、`supabase/migrations/20260708000000_initial_schema.sql`
を修正済み:

- **`guard_user_update` / `guard_loan_update` トリガーが superuser/バッチ処理からの
  更新を一律拒否していた**。`auth.uid()` は JWTクレームが無いセッション(psqlでの
  直接操作、service_role相当のバッチ処理など)では null になるが、両トリガーは
  `is_admin()`/`is_operator()` が null 起因で false になることを考慮しておらず、
  「管理者のみ変更できます」等のエラーで弾いていた。`seed.sql` の
  `update public.users set group_id = ...` が実際にこのバグで失敗することを
  確認した。修正: `auth.uid() is null` の場合は信頼して素通りさせる分岐を追加。
- **`seed.sql` が `auth.users` の `confirmation_token` 等のトークン系カラムを
  NULL のまま挿入していた**。GoTrue側のGo構造体が非nullable文字列としてスキャン
  するため、ログイン時に "converting NULL to string is unsupported" で失敗する。
  修正: 該当カラムに空文字 `''` を明示するよう `seed.sql` を修正。

なお、この検証専用に用意したツール(`supabase/local-bootstrap.sql`,
`supabase/local-gotrue-env.sh`, `supabase/local-gotrue-proxy.js`)は **Docker無し
環境でSupabaseスタックの代替を組むための一時的な検証用スクリプト**であり、
本来の `supabase start`(Docker)を使うワークフローでは不要・未使用。削除して構わない。

## ロール区分 (2026-07-08)

`users.role` は `admin`/`member`/`external` の3値のみ。モバイルの
「運用担当者」「利用者」の区別は role だけで判定する
(`role='member'` は全員 operator 相当)。詳細は `CLAUDE.md` 参照。

## devices.name カラムの追加 (2026-07-09)

仕様書 4-3 の `devices` カラム一覧には無いが、7-3 の検索仕様
(「端末名・管理コード・機種名・メーカーで横断検索」)が `model` とは別に
「端末名」を要求しているため `name text`(任意入力)を追加した。
未入力の端末は `model` を表示名としてフロント側でフォールバック表示する想定。

## loans.notified_at カラムの追加

仕様書 4-4 のカラム一覧には無いが、7-4 の返却リマインドSlack通知を
重複送信しないためのフラグとして追加。`return_reminder_days` 以内に
到達し未送信の貸出だけを通知対象にする (Phase7 で使用)。

## RLSポリシーの権限設計

- `is_admin()` / `is_operator()` (admin+member) は SECURITY DEFINER 関数。
  `users` テーブル自身のRLSと再帰しないようにするため。
- 運用担当者(member)は **貸出・返却を「自分の分だけ」ではなく誰の分でも操作できる**
  (6-2「貸出先を選択」「貸出一覧から対象端末を選んで返却」に対応するため、
  旧仕様の「他人の返却は不可」という記述より個別要件を優先した)。
- 端末の登録(INSERT)は admin/member 両方可 (6-2 端末自己登録)。
  編集・廃止・削除は admin のみ。
- 社外利用者(external)への貸出可否は `settings.allow_external_borrow` を
  `check_loan_insert` トリガー内で強制する (API層のバリデーションだけに頼らない)。
- 貸出中の端末は削除不可 (`guard_device_delete` トリガー、7-5)。

## QRコードのペイロード仕様 (7-1)

貸出用と登録用でtype識別子を分ける。JSON文字列をそのままQR化する:

```json
{"v": 1, "type": "borrow", "device_id": "<uuid>"}   // 端末ごとの貸出用QR
{"v": 1, "type": "register"}                        // 新規端末登録用QR
```

- 生成: 管理システム (`admin/src/components/QrModals.tsx`)。貸出用QRは端末詳細
  モーダル、登録用QRは端末一覧ツールバーの「登録用QR」から表示
- 読み取り: モバイル (`mobile/src/types.ts` の `parseQrPayload`)。期待typeと
  一致しないQR・JSONでないQRはエラー表示して処理を中断する
- 変更時は必ず両ファイルを対で更新すること

## モバイルの画面構成

単一Expoアプリ。ログイン後 `users.role` で画面分岐 (UI表示の制御のみ。
実権限はAPI+RLSが担保):

- operator (admin/member): 端末一覧(貸出) / 返却(全貸出対象) / 端末登録
  (expo-device自動取得 + 登録用QR読み取り) / マイ端末
- user (external): QRで借りる / マイ端末(返却)

`allow_external_borrow` オフ時の社外利用者の貸出ブロックは
DBトリガー(check_loan_insert)のエラーがAPI経由でそのまま表示される。

npm audit: admin/backend は脆弱性0件。mobile は Expo CLI 系の推移的依存に
moderate 11件 (highなし。仕様7-6の必須修正対象はhighのみ)。

## ローカル開発

この開発コンテナには Docker デーモンが無いため `supabase start` を
実行できず、DBマイグレーション・APIの実地検証は未実施。
Docker が使える環境で以下を実行して確認すること:

```bash
supabase start
supabase db reset   # migrations + seed.sql を適用

cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload
```

`backend/tests` はDB接続なしで実行可能 (`pytest`)。ロールガード・JWT検証の
単体テストのみで、RLSを含む結合動作の検証にはローカルSupabaseが必要。

シードユーザー (パスワードは全員 `password123`):

| メール | ロール |
|---|---|
| admin@example.com | admin |
| operator@example.com | member (運用担当者) |
| external@example.com | external (利用者) |
