import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { AuthProvider, useAuth } from './auth/AuthContext'
import { Layout } from './components/Layout'
import { DevicesPage } from './pages/DevicesPage'
import { LoginPage } from './pages/LoginPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
})

function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <h1 className="page-title">{title}</h1>
      <div className="empty-state">この画面は後続フェーズで実装予定です</div>
    </div>
  )
}

function Gate() {
  const { session, profile, loading, signOut } = useAuth()

  if (loading) {
    return <div className="empty-state">読み込み中…</div>
  }
  if (!session) {
    return <LoginPage />
  }
  // 管理システム(Web)は管理者専用 (仕様3)。UI表示の制御であり、
  // 実際の権限はバックエンドAPI + RLSで担保される。
  if (!profile || profile.role !== 'admin') {
    return (
      <div className="login-page">
        <div className="login-card">
          <h1>アクセス権限がありません</h1>
          <p className="muted">管理システムは管理者(admin)専用です。モバイルアプリをご利用ください。</p>
          <button onClick={() => void signOut()}>ログアウト</button>
        </div>
      </div>
    )
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Placeholder title="ダッシュボード" />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/groups" element={<Placeholder title="グループ管理" />} />
        <Route path="/users" element={<Placeholder title="利用者管理" />} />
        <Route path="/os-support" element={<Placeholder title="マスタデータ管理" />} />
        <Route path="/settings" element={<Placeholder title="設定" />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
