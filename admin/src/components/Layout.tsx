import { NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../types'

// 全画面共通のサイドバーナビゲーション (日本語ラベル, 仕様5)
const NAV_ITEMS = [
  { to: '/', label: 'ダッシュボード' },
  { to: '/devices', label: '端末一覧' },
  { to: '/groups', label: 'グループ管理' },
  { to: '/users', label: '利用者管理' },
  { to: '/os-support', label: 'マスタデータ管理' },
  { to: '/settings', label: '設定' },
]

export function Layout() {
  const { profile, signOut } = useAuth()

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">📦 Device Ledger</div>
        <nav>
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div>{profile?.name}</div>
          <div className="muted">{profile ? ROLE_LABELS[profile.role] : ''}</div>
          <button onClick={() => void signOut()}>ログアウト</button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
