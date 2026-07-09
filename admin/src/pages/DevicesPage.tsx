import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, QrCode, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useAuth } from '../auth/AuthContext'
import { DeviceCreateModal, DeviceDetailModal } from '../components/DeviceModals'
import { RegisterQrModal } from '../components/QrModals'
import { api } from '../lib/api'
import {
  CATEGORY_LABELS,
  isOverdue,
  STATUS_LABELS,
  type Device,
  type Group,
  type User,
} from '../types'

type Tab = 'all' | 'lending' | 'overdue'

const TAB_LABELS: Record<Tab, string> = {
  all: 'すべて',
  lending: '貸出中',
  overdue: '期限超過',
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

export function DevicesPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<Tab>('all')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [osType, setOsType] = useState('')
  const [status, setStatus] = useState('')
  const [groupId, setGroupId] = useState('')
  const [borrowerId, setBorrowerId] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [showRegisterQr, setShowRegisterQr] = useState(false)
  const [selected, setSelected] = useState<Device | null>(null)

  // 検索バーはリアルタイム絞り込み (7-3)。API負荷を抑えるため300msデバウンス。
  const debouncedSearch = useDebounced(search, 300)

  const params = new URLSearchParams()
  if (debouncedSearch) params.set('q', debouncedSearch)
  if (category) params.set('category', category)
  if (osType) params.set('os_type', osType)
  if (status) params.set('status', status)
  if (groupId) params.set('group_id', groupId)
  params.set('tab', tab)

  const devicesQuery = useQuery({
    queryKey: ['devices', params.toString()],
    queryFn: () => api<Device[]>(`/devices?${params.toString()}`),
  })

  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: () => api<Group[]>('/groups'),
  })

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api<User[]>('/users'),
  })

  // 「借用端末」絞り込み (7-3): APIにborrowerパラメータが無いためクライアント側で絞る
  const devices = useMemo(() => {
    const all = devicesQuery.data ?? []
    if (!borrowerId) return all
    return all.filter((d) => d.current_borrower_id === borrowerId)
  }, [devicesQuery.data, borrowerId])

  // OS種類プルダウンの選択肢は登録済み端末から動的に生成
  const osTypes = useMemo(() => {
    const set = new Set<string>()
    for (const d of devicesQuery.data ?? []) if (d.os_type) set.add(d.os_type)
    return [...set].sort()
  }, [devicesQuery.data])

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['devices'] })
  }

  return (
    <div>
      <h1 className="page-title">端末一覧</h1>

      <div className="tabs">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search" style={{ position: 'relative' }}>
          <Search
            size={15}
            color="var(--text-tertiary)"
            style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            style={{ width: '100%', paddingLeft: 32 }}
            placeholder="端末名・管理コード・機種名・メーカーで検索"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">グループ: すべて</option>
          {(groupsQuery.data ?? []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">分類: すべて</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={osType} onChange={(e) => setOsType(e.target.value)}>
          <option value="">OS種類: すべて</option>
          {osTypes.map((os) => (
            <option key={os} value={os}>
              {os}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">ステータス: すべて</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select value={borrowerId} onChange={(e) => setBorrowerId(e.target.value)}>
          <option value="">借用者: すべて</option>
          {(usersQuery.data ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        {profile?.role === 'admin' && (
          <>
            <button onClick={() => setShowRegisterQr(true)}>
              <QrCode size={14} />
              登録用QR
            </button>
            <button className="primary" onClick={() => setShowCreate(true)}>
              <Plus size={14} />
              端末追加
            </button>
          </>
        )}
      </div>

      {devicesQuery.isLoading ? (
        <div className="empty-state">読み込み中…</div>
      ) : devicesQuery.isError ? (
        <div className="empty-state error-text">
          {devicesQuery.error instanceof Error ? devicesQuery.error.message : '取得に失敗しました'}
        </div>
      ) : devices.length === 0 ? (
        <div className="empty-state">該当する端末がありません</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>管理コード</th>
                <th>端末名</th>
                <th>分類</th>
                <th>メーカー / 機種</th>
                <th>OS</th>
                <th>ステータス</th>
                <th>借用者</th>
                <th>返却期限</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => {
                const overdue = isOverdue(d)
                return (
                  <tr key={d.id} className={overdue ? 'overdue' : ''} onClick={() => setSelected(d)}>
                    <td>{d.device_code}</td>
                    <td>{d.name || d.model || '-'}</td>
                    <td>{CATEGORY_LABELS[d.category]}</td>
                    <td>
                      {[d.manufacturer, d.model].filter(Boolean).join(' / ') || '-'}
                    </td>
                    <td>{d.os_type ? `${d.os_type} ${d.os_version ?? ''}`.trim() : '-'}</td>
                    <td>
                      <span className={`badge ${d.status}`}>{STATUS_LABELS[d.status]}</span>
                      {overdue && <span className="badge overdue" style={{ marginLeft: 6 }}>期限超過</span>}
                    </td>
                    <td>{d.current_borrower_name ?? '-'}</td>
                    <td>{d.due_date ?? '-'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {showRegisterQr && <RegisterQrModal onClose={() => setShowRegisterQr(false)} />}
      {showCreate && (
        <DeviceCreateModal
          onClose={() => setShowCreate(false)}
          onSaved={() => {
            setShowCreate(false)
            refresh()
          }}
        />
      )}
      {selected && (
        <DeviceDetailModal
          device={selected}
          canEdit={profile?.role === 'admin'}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
