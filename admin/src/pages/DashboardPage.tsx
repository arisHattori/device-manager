import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { api } from '../lib/api'
import { CATEGORY_LABELS, type DashboardSummary, type DeviceCategory, type Setting } from '../types'

// dataviz 検証済みカテゴリカルパレット (validate_palette.js PASS, 白サーフェス)。
// 色はカテゴリ(エンティティ)に固定で対応させ、順位や件数では塗り替えない。
const CATEGORY_COLORS: Record<DeviceCategory, string> = {
  smartphone: '#2a78d6',
  tablet: '#1baf7a',
  pc: '#eda100',
  printer: '#008300',
  peripheral: '#4a3aa7',
}
const ACCENT = '#2a78d6'
const GRID = '#e1e0d9'
const MUTED = '#898781'

type CardKey = 'category' | 'monthly' | 'group'

const CARD_LABELS: Record<CardKey, string> = {
  category: 'カテゴリ別内訳',
  monthly: '月別貸出件数 (直近12ヶ月)',
  group: 'グループ別 貸出中端末数',
}

const CARD_ORDER_KEY = 'dashboard-card-order'
const CARD_HIDDEN_KEY = 'dashboard-card-hidden'

function loadOrder(): CardKey[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CARD_ORDER_KEY) ?? '[]') as CardKey[]
    const valid = saved.filter((k): k is CardKey => k in CARD_LABELS)
    if (valid.length === Object.keys(CARD_LABELS).length) return valid
  } catch {
    /* fall through */
  }
  return ['category', 'monthly', 'group']
}

function loadHidden(): CardKey[] {
  try {
    return (JSON.parse(localStorage.getItem(CARD_HIDDEN_KEY) ?? '[]') as CardKey[]).filter(
      (k): k is CardKey => k in CARD_LABELS,
    )
  } catch {
    return []
  }
}

function StatTile({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string
  value: number
  tone?: 'danger'
  icon: LucideIcon
}) {
  return (
    <div className="stat-tile">
      <div className="stat-label">
        <Icon size={14} />
        {label}
      </div>
      <div className={`stat-value${tone === 'danger' ? ' danger' : ''}`}>{value}</div>
    </div>
  )
}

export function DashboardPage() {
  const [order, setOrder] = useState<CardKey[]>(loadOrder)
  const [hidden, setHidden] = useState<CardKey[]>(loadHidden)

  useEffect(() => localStorage.setItem(CARD_ORDER_KEY, JSON.stringify(order)), [order])
  useEffect(() => localStorage.setItem(CARD_HIDDEN_KEY, JSON.stringify(hidden)), [hidden])

  // ダッシュボード自動更新間隔は settings の auto_refresh_interval に従う (4-6)
  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<Setting[]>('/settings'),
    staleTime: 5 * 60 * 1000,
  })
  const refreshSeconds = Number(
    settingsQuery.data?.find((s) => s.key === 'auto_refresh_interval')?.value ?? 60,
  )

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api<DashboardSummary>('/dashboard/summary'),
    refetchInterval: Math.max(refreshSeconds, 10) * 1000,
  })

  const summary = summaryQuery.data

  if (summaryQuery.isLoading) {
    return (
      <div>
        <h1 className="page-title">ダッシュボード</h1>
        <div className="empty-state">読み込み中…</div>
      </div>
    )
  }
  if (!summary) {
    return (
      <div>
        <h1 className="page-title">ダッシュボード</h1>
        <div className="empty-state error-text">集計データを取得できませんでした</div>
      </div>
    )
  }

  const categoryData = summary.category_breakdown.map((row) => ({
    ...row,
    label: CATEGORY_LABELS[row.category],
    fill: CATEGORY_COLORS[row.category],
  }))
  const groupData = summary.group_lending_breakdown.map((row) => ({
    ...row,
    label: row.group_name ?? '未所属',
  }))

  const toggleCard = (key: CardKey) =>
    setHidden((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))

  const moveCard = (key: CardKey, delta: -1 | 1) =>
    setOrder((prev) => {
      const idx = prev.indexOf(key)
      const next = idx + delta
      if (next < 0 || next >= prev.length) return prev
      const copy = [...prev]
      copy.splice(idx, 1)
      copy.splice(next, 0, key)
      return copy
    })

  const cards: Record<CardKey, JSX.Element> = {
    category: (
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie
            data={categoryData}
            dataKey="count"
            nameKey="label"
            innerRadius={60}
            outerRadius={90}
            paddingAngle={2}
            // コントラストが3:1未満の色があるため直接ラベル必須 (relief rule)
            label={({ label, count }) => `${label} ${count}`}
          >
            {categoryData.map((row) => (
              <Cell key={row.category} fill={row.fill} stroke="#fff" strokeWidth={2} />
            ))}
          </Pie>
          <Tooltip formatter={(value: number, name: string) => [`${value}台`, name]} />
        </PieChart>
      </ResponsiveContainer>
    ),
    monthly: (
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={summary.monthly_loans} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="month" stroke={MUTED} tickLine={false} fontSize={11} />
          <YAxis stroke={MUTED} tickLine={false} allowDecimals={false} fontSize={11} />
          <Tooltip formatter={(value: number) => [`${value}件`, '貸出件数']} />
          <Line type="monotone" dataKey="count" stroke={ACCENT} strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    ),
    group: (
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={groupData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="label" stroke={MUTED} tickLine={false} fontSize={11} />
          <YAxis stroke={MUTED} tickLine={false} allowDecimals={false} fontSize={11} />
          <Tooltip formatter={(value: number) => [`${value}台`, '貸出中']} />
          <Bar dataKey="count" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    ),
  }

  return (
    <div>
      <h1 className="page-title">ダッシュボード</h1>

      <div style={{ display: 'flex', gap: 14, marginBottom: 22, flexWrap: 'wrap' }}>
        <StatTile label="総端末数" value={summary.total_devices} icon={Boxes} />
        <StatTile label="貸出中" value={summary.lending_devices} icon={Clock} />
        <StatTile label="貸出可能" value={summary.available_devices} icon={CheckCircle2} />
        <StatTile
          label="期限超過"
          value={summary.overdue_devices}
          tone={summary.overdue_devices > 0 ? 'danger' : undefined}
          icon={AlertTriangle}
        />
      </div>

      <div className="toolbar" style={{ marginBottom: 16 }}>
        <span className="muted">表示カード:</span>
        {order.map((key) => (
          <label key={key} className="check-row" style={{ fontSize: 13 }}>
            <input type="checkbox" checked={!hidden.includes(key)} onChange={() => toggleCard(key)} />
            {CARD_LABELS[key]}
          </label>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {order
          .filter((key) => !hidden.includes(key))
          .map((key) => (
            <div key={key} className="chart-card">
              <div className="chart-head">
                <strong>{CARD_LABELS[key]}</strong>
                <span className="chart-nav">
                  <button onClick={() => moveCard(key, -1)} title="左へ移動">
                    <ChevronLeft size={14} />
                  </button>
                  <button onClick={() => moveCard(key, 1)} title="右へ移動">
                    <ChevronRight size={14} />
                  </button>
                </span>
              </div>
              {cards[key]}
            </div>
          ))}
      </div>
    </div>
  )
}
