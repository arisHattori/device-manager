# Device Ledger（デバイス台帳管理システム）

社内開発チーム向けに「誰がどの端末を持っているか」を可視化するデバイス台帳管理システム。
MDM 的なリモート制御（リモートロック・ワイプ等）は一切行いません。

プロジェクトの正式仕様は [`device-ledger-spec.md`](device-ledger-spec.md)、
Claude Code 向けの作業ルールは [`CLAUDE.md`](CLAUDE.md) を参照してください。

## 構成

| ディレクトリ | 内容 |
|---|---|
| `supabase/` | DB スキーマ・RLS ポリシー（Supabase CLI マイグレーション・シード） |
| `backend/` | FastAPI（認証・API・Slack返却リマインド通知バッチ） |
| `admin/` | 管理システム React + TypeScript + Vite（ダッシュボード・端末/グループ/利用者/マスタ管理・設定・QR表示） |
| `mobile/` | モバイルアプリ React Native + Expo（単一アプリ、ロールで運用担当者/利用者画面に分岐、QR貸出・端末自己登録） |
| `docs/implementation-notes.md` | 仕様書を補足する実装上の決定事項（QRペイロード仕様など） |

## 技術スタック

- 管理画面: React + TypeScript + Vite
- モバイル: React Native + Expo（単一アプリ、ログイン後にロールで画面分岐）
- バックエンド: FastAPI (Python)
- DB / 認証: Supabase (PostgreSQL + Auth)。現フェーズはローカルのみ（Supabase CLI + Docker、クラウドアカウント不要）

## ローカル開発

```bash
# Supabase (Postgres + Auth + Studio) を Docker で起動し、マイグレーション + シードを適用
supabase start
supabase db reset
```

```bash
# バックエンド (FastAPI)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload
```

```bash
# 管理システム (React + Vite) — http://localhost:5173
cd admin
npm install
cp .env.example .env   # supabase start の出力から ANON_KEY を貼り付け
npm run dev
```

```bash
# モバイルアプリ (Expo)
cd mobile
npm install
cp .env.example .env   # PCのLAN IPとANON_KEYを設定 (シミュレータ/実機からlocalhostは不可)
npx expo start
```

シードユーザー（パスワードは全員 `password123`）: `admin@example.com` (admin) /
`operator@example.com` (member=運用担当者) / `external@example.com` (external=利用者)。

詳細は [`device-ledger-spec.md`](device-ledger-spec.md) と
[`docs/implementation-notes.md`](docs/implementation-notes.md) を参照してください。
