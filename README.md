# デバイス台帳管理システム

社内開発チーム向けに「誰がどの端末を持っているか」を可視化するデバイス台帳管理システム。
MDM 的なリモート制御は行いません。

## 構成

| ディレクトリ | 内容 |
|---|---|
| `supabase/` | DB スキーマ・RLS ポリシー（Supabase CLI マイグレーション） |
| `docs/design.md` | 設計書（データモデル / RLS / 画面設計 / 実装方針） |
| `backend/` | FastAPI（予定） |
| `frontend/` | React + TypeScript + Vite 管理画面（予定） |
| `mobile/` | React Native + Expo（予定） |

## 技術スタック

- 管理画面: React + TypeScript + Vite
- モバイル: React Native + Expo
- バックエンド: FastAPI (Python)
- DB / 認証: Supabase (PostgreSQL + Auth)。現フェーズはローカルのみ（Supabase CLI + Docker）

## ローカル開発

```bash
# Supabase (Postgres + Auth + Studio) を Docker で起動し、マイグレーションを適用
supabase start
supabase db reset
```

詳細は [docs/design.md](docs/design.md) を参照してください。
