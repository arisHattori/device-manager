import {
  Boxes,
  LayoutGrid,
  LogOut,
  Settings as SettingsIcon,
  UsersRound,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../types'

// 全画面共通のサイドバーナビゲーション (日本語ラベル, 仕様5)
const NAV_ITEMS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'ダッシュボード', icon: LayoutGrid },
  { to: '/devices', label: '端末一覧', icon: Boxes },
  { to: '/groups', label: 'グループ管理', icon: UsersRound },
  { to: '/users', label: '利用者管理', icon: UsersRound },
  { to: '/os-support', label: 'マスタデータ管理', icon: Wrench },
  { to: '/settings', label: '設定', icon: SettingsIcon },
]

export function Layout() {
  const { profile, signOut } = useAuth()
  const initial = profile?.name?.charAt(0) ?? '?'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="logo-badge">
            <Boxes size={16} color="#fff" />
          </span>
          Device Ledger
        </div>
        <nav>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                <Icon size={16} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">{initial}</div>
          <div className="who">
            <div className="name">{profile?.name}</div>
            <div className="role">{profile ? ROLE_LABELS[profile.role] : ''}</div>
          </div>
          <button className="icon-btn" onClick={() => void signOut()} title="ログアウト">
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
